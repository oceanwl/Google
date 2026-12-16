import React, {useCallback, useEffect, useRef, useState} from 'react';
import type {CalculatorSettings, CalendarClockOverride} from '../types';
import {extractFirstFourDigitDdMm} from '../utils/dateFormatDetector';
import {dispatchSilentNotification} from '../utils/notifications';

interface CalculatorViewProps {
  secretNumber: number | null;
  settings: CalculatorSettings;
  onUpdateSettings?: (next: CalculatorSettings) => void;
  onDetectDdMm?: (val: CalendarClockOverride) => void;
  onBackToHome: () => void;
  isExiting?: boolean;
  skipEnterAnimation?: boolean;
}

type OpKey = 'add' | 'subtract' | 'multiply' | 'divide';
type ExprToken = {type: 'num' | 'op'; val: string};

const MAX_INPUT_DIGITS = 15;
const DECIMALS = 18n;
const SCALE = 10n ** DECIMALS;
const DISPLAY_FRAC_LIMIT = 9;

// Clock SVG paths (44x44 viewBox): 9am (normal) vs 3pm (armed)
const CLOCK_PATH_9AM = 'M22 14V22H15';
const CLOCK_PATH_3PM = 'M22 14V22H29';

// Calculator SVG paths (44x44 viewBox): 9 dots (notify OFF) vs 6 dots (notify ON)
const CALC_BASE_AND_6_DOTS =
  'M16.5 8H27.5A3.5 3.5 0 0 1 31 11.5V32.5A3.5 3.5 0 0 1 27.5 36H16.5A3.5 3.5 0 0 1 13 32.5V11.5A3.5 3.5 0 0 1 16.5 8Z' +
  'M16.75 11.5H27.25A1.25 1.25 0 0 1 28.5 12.75V15.75A1.25 1.25 0 0 1 27.25 17H16.75A1.25 1.25 0 0 1 15.5 15.75V12.75A1.25 1.25 0 0 1 16.75 11.5Z' +
  'M15.5 21.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' +
  'M20.5 21.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' +
  'M25.5 21.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' +
  'M15.5 26a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' +
  'M20.5 26a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' +
  'M25.5 26a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z';

const CALC_BOTTOM_ROW_3_DOTS =
  'M15.5 30.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' +
  'M20.5 30.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' +
  'M25.5 30.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z';

const CALC_PATH_9_DOTS = CALC_BASE_AND_6_DOTS + CALC_BOTTOM_ROW_3_DOTS;

const OP_TEXT_SYMBOL: Record<OpKey, string> = {
  add: '+',
  subtract: '-',
  multiply: '×',
  divide: '÷',
};

function parseScaled(str: string): bigint {
  if (!str || str === '-' || str === '-0' || str === '0' || str === '0.') {
    return 0n;
  }
  const neg = str.startsWith('-');
  const unsigned = neg ? str.slice(1) : str;
  const parts = unsigned.split('.');
  const intPart = parts[0] || '0';
  const rawFrac = (parts[1] || '').slice(0, Number(DECIMALS));
  const paddedFrac = rawFrac.padEnd(Number(DECIMALS), '0');
  const combined = BigInt(intPart) * SCALE + BigInt(paddedFrac || '0');
  return neg ? -combined : combined;
}

function scaledToPlainString(
  scaled: bigint,
  maxFracDigits = DISPLAY_FRAC_LIMIT,
): string {
  if (scaled === 0n) return '0';
  const neg = scaled < 0n;
  let abs = neg ? -scaled : scaled;
  const dropDigits = Number(DECIMALS) - maxFracDigits;
  if (dropDigits > 0) {
    const factor = 10n ** BigInt(dropDigits);
    abs = ((abs + factor / 2n) / factor) * factor;
  }
  const intPart = abs / SCALE;
  const fracVal = abs % SCALE;
  if (fracVal === 0n) {
    return intPart === 0n ? '0' : (neg ? '-' : '') + intPart.toString();
  }
  let fracStr = fracVal
    .toString()
    .padStart(Number(DECIMALS), '0')
    .slice(0, maxFracDigits);
  fracStr = fracStr.replace(/0+$/, '');
  if (!fracStr) {
    return intPart === 0n ? '0' : (neg ? '-' : '') + intPart.toString();
  }
  return (neg ? '-' : '') + intPart.toString() + '.' + fracStr;
}

function evaluateBinary(op: OpKey, lhs: bigint, rhs: bigint): bigint | null {
  switch (op) {
    case 'add':
      return lhs + rhs;
    case 'subtract':
      return lhs - rhs;
    case 'multiply': {
      const prod = lhs * rhs;
      const half = prod >= 0n ? SCALE / 2n : -(SCALE / 2n);
      return (prod + half) / SCALE;
    }
    case 'divide': {
      if (rhs === 0n) return null;
      const num = lhs * SCALE * 10n;
      const quot10 = num / rhs;
      return quot10 >= 0n ? (quot10 + 5n) / 10n : (quot10 - 5n) / 10n;
    }
  }
}

function opPrecedence(op: OpKey): number {
  return op === 'multiply' || op === 'divide' ? 2 : 1;
}

function addGroupingSeparators(intStr: string): string {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatInputString(raw: string): string {
  if (raw === '-0') return '-0';
  const neg = raw.startsWith('-');
  const unsigned = neg ? raw.slice(1) : raw;
  const hasDot = unsigned.includes('.');
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const formattedInt =
    intPart.length > 1 && intPart.startsWith('0')
      ? intPart
      : addGroupingSeparators(intPart);
  const prefix = neg ? '-' : '';
  return hasDot
    ? `${prefix}${formattedInt}.${fracPart}`
    : `${prefix}${formattedInt}`;
}

function formatForcedOutput(raw: string): string {
  const neg = raw.startsWith('-');
  const unsigned = neg ? raw.slice(1) : raw;
  if (
    unsigned.length > 1 &&
    unsigned.startsWith('0') &&
    !unsigned.startsWith('0.')
  ) {
    return raw;
  }
  return formatInputString(raw);
}

function formatScaledValue(scaled: bigint): string {
  if (scaled === 0n) return '0';
  const plain = scaledToPlainString(scaled, DISPLAY_FRAC_LIMIT);
  const unsigned = plain.startsWith('-') ? plain.slice(1) : plain;
  const intLen = unsigned.split('.')[0].length;
  if (intLen > MAX_INPUT_DIGITS) {
    const asNum = Number(plain);
    if (Number.isFinite(asNum)) {
      return asNum.toExponential(5).replace('+', '');
    }
  }
  return formatInputString(plain);
}

function sanitizeSecretDigits(raw: string): string {
  const cleaned = raw.endsWith('.') ? raw.slice(0, -1) : raw;
  if (cleaned === '-0' || cleaned === '-' || cleaned === '') return '0';
  return cleaned;
}

class CalculatorEngine {
  displayText = '0';
  activeOperation: OpKey | null = null;
  showsClearEntry = false;
  expressionStack: {operand: bigint; op: OpKey}[] = [];
  currentInputString = '0';
  currentValue = 0n;
  isTypingNumber = false;
  isErrorState = false;
  lastOperation: OpKey | null = null;
  lastOperand: bigint | null = null;
  armingStage: 'idle' | 'cleared' | 'entering' = 'idle';
  secretDigits = '';
  forcedRawNumber: string | null = null;
  expressionTokens: ExprToken[] = [];

  constructor(initialForced?: string | null) {
    this.forcedRawNumber = initialForced ?? null;
  }

  get isArmed(): boolean {
    return this.forcedRawNumber !== null;
  }

  private clearExpressionTracking() {
    this.expressionTokens = [];
  }

  private syncCurrentNumberToken(rawNumber: string) {
    const cleaned = sanitizeSecretDigits(rawNumber);
    const len = this.expressionTokens.length;
    if (len === 0 || this.expressionTokens[len - 1].type === 'op') {
      this.expressionTokens.push({type: 'num', val: cleaned});
    } else {
      this.expressionTokens[len - 1].val = cleaned;
    }
  }

  private pushOperatorToken(op: OpKey) {
    const sym = OP_TEXT_SYMBOL[op];
    const len = this.expressionTokens.length;
    if (len === 0) {
      this.expressionTokens.push({
        type: 'num',
        val: sanitizeSecretDigits(this.currentInputString),
      });
      this.expressionTokens.push({type: 'op', val: sym});
    } else if (this.expressionTokens[len - 1].type === 'op') {
      this.expressionTokens[len - 1].val = sym;
    } else {
      this.expressionTokens.push({type: 'op', val: sym});
    }
  }

  getFormattedExpression(): string {
    if (this.expressionTokens.length === 0) return '';
    return this.expressionTokens.map((t) => t.val).join(' ');
  }

  private resetStateToZero() {
    this.expressionStack = [];
    this.currentInputString = '0';
    this.currentValue = 0n;
    this.isTypingNumber = false;
    this.isErrorState = false;
    this.activeOperation = null;
    this.showsClearEntry = false;
    this.lastOperation = null;
    this.lastOperand = null;
    this.displayText = '0';
  }

  private enterErrorState() {
    this.resetStateToZero();
    this.isErrorState = true;
    this.showsClearEntry = true;
    this.displayText = 'Error';
  }

  private isEnteringLeadingZeroSecret(): boolean {
    return (
      this.armingStage === 'entering' &&
      this.secretDigits.startsWith('0') &&
      !this.secretDigits.includes('.')
    );
  }

  clear() {
    if (this.showsClearEntry) {
      this.currentInputString = '0';
      this.currentValue = 0n;
      this.isTypingNumber = false;
      this.isErrorState = false;
      this.showsClearEntry = false;
      this.displayText = '0';
      if (this.expressionStack.length > 0) {
        this.activeOperation =
          this.expressionStack[this.expressionStack.length - 1].op;
        if (
          this.expressionTokens.length > 0 &&
          this.expressionTokens[this.expressionTokens.length - 1].type === 'num'
        ) {
          this.expressionTokens.pop();
        }
      } else {
        this.lastOperation = null;
        this.lastOperand = null;
        this.activeOperation = null;
        this.clearExpressionTracking();
      }
    } else {
      this.resetStateToZero();
      this.clearExpressionTracking();
    }
    this.armingStage = 'cleared';
    this.secretDigits = '';
  }

  clock() {
    if (this.armingStage === 'entering') {
      this.clearExpressionTracking();
      this.forcedRawNumber = sanitizeSecretDigits(this.secretDigits);
      this.resetStateToZero();
      this.armingStage = 'idle';
      this.secretDigits = '';
    } else if (this.armingStage === 'cleared') {
      this.clearExpressionTracking();
      this.forcedRawNumber = null;
      this.resetStateToZero();
      this.armingStage = 'idle';
      this.secretDigits = '';
    } else {
      this.armingStage = 'idle';
    }
  }

  digit(d: string) {
    const ch = String(d);
    if (this.isErrorState) {
      this.resetStateToZero();
      this.clearExpressionTracking();
    }
    if (!this.isTypingNumber && this.expressionStack.length === 0) {
      this.expressionTokens = [];
    }
    this.activeOperation = null;
    this.showsClearEntry = true;
    if (!this.isTypingNumber) {
      this.currentInputString = ch;
      this.isTypingNumber = true;
    } else {
      const digitCount = this.currentInputString.replace(/\D/g, '').length;
      if (digitCount >= MAX_INPUT_DIGITS) return;
      if (this.currentInputString === '0') {
        if (
          this.armingStage === 'cleared' ||
          this.isEnteringLeadingZeroSecret()
        ) {
          this.currentInputString += ch;
        } else {
          this.currentInputString = ch;
        }
      } else if (this.currentInputString === '-0') {
        this.currentInputString = '-' + ch;
      } else {
        this.currentInputString += ch;
      }
    }
    this.currentValue = parseScaled(this.currentInputString);
    this.displayText = formatInputString(this.currentInputString);

    if (this.armingStage === 'cleared' || this.armingStage === 'entering') {
      this.armingStage = 'entering';
      this.secretDigits = this.currentInputString;
    } else {
      this.armingStage = 'idle';
    }
    this.syncCurrentNumberToken(this.currentInputString);
  }

  decimal() {
    if (this.isErrorState) {
      this.resetStateToZero();
      this.clearExpressionTracking();
    }
    if (!this.isTypingNumber && this.expressionStack.length === 0) {
      this.expressionTokens = [];
    }
    this.activeOperation = null;
    this.showsClearEntry = true;
    if (!this.isTypingNumber) {
      this.currentInputString = '0.';
      this.currentValue = 0n;
      this.isTypingNumber = true;
    } else if (!this.currentInputString.includes('.')) {
      const digitCount = this.currentInputString.replace(/\D/g, '').length;
      if (digitCount >= MAX_INPUT_DIGITS) return;
      this.currentInputString += '.';
    }
    this.displayText = formatInputString(this.currentInputString);

    if (this.armingStage === 'cleared' || this.armingStage === 'entering') {
      this.armingStage = 'entering';
      this.secretDigits = this.currentInputString;
    } else {
      this.armingStage = 'idle';
    }
    this.syncCurrentNumberToken(this.currentInputString);
  }

  toggleSign() {
    if (this.isErrorState) {
      this.resetStateToZero();
      this.clearExpressionTracking();
    }
    if (this.isTypingNumber || this.activeOperation !== null) {
      if (!this.isTypingNumber) {
        this.currentInputString = '-0';
        this.currentValue = 0n;
        this.isTypingNumber = true;
        this.activeOperation = null;
      } else if (this.currentInputString.startsWith('-')) {
        this.currentInputString = this.currentInputString.slice(1);
      } else {
        this.currentInputString = '-' + this.currentInputString;
      }
      this.currentValue = parseScaled(this.currentInputString);
      this.displayText = formatInputString(this.currentInputString);
    } else {
      if (this.currentValue === 0n) {
        this.currentInputString = '-0';
        this.isTypingNumber = true;
        this.displayText = '-0';
      } else {
        this.currentValue = -this.currentValue;
        this.currentInputString = scaledToPlainString(this.currentValue);
        this.displayText = formatScaledValue(this.currentValue);
      }
    }
    if (this.armingStage === 'cleared' || this.armingStage === 'entering') {
      this.armingStage = 'entering';
      this.secretDigits = this.currentInputString;
    } else {
      this.armingStage = 'idle';
    }
    this.syncCurrentNumberToken(this.currentInputString);
  }

  percent() {
    if (this.isErrorState) return;
    this.armingStage = 'idle';
    const hundred = 100n * SCALE;
    let result: bigint;
    const pending = this.expressionStack[this.expressionStack.length - 1];
    if (pending && (pending.op === 'add' || pending.op === 'subtract')) {
      const pct = evaluateBinary('divide', this.currentValue, hundred) ?? 0n;
      result = evaluateBinary('multiply', pending.operand, pct) ?? 0n;
    } else {
      result = evaluateBinary('divide', this.currentValue, hundred) ?? 0n;
    }
    this.currentValue = result;
    this.currentInputString = scaledToPlainString(result);
    this.isTypingNumber = false;
    this.activeOperation = null;
    this.displayText = formatScaledValue(result);
    this.syncCurrentNumberToken(this.currentInputString);
  }

  operation(op: OpKey) {
    this.armingStage = 'idle';
    if (this.isErrorState) return;
    this.pushOperatorToken(op);
    if (this.isTypingNumber) {
      while (
        this.expressionStack.length > 0 &&
        opPrecedence(this.expressionStack[this.expressionStack.length - 1].op) >=
          opPrecedence(op)
      ) {
        const prev = this.expressionStack.pop()!;
        const evaluated = evaluateBinary(
          prev.op,
          prev.operand,
          this.currentValue,
        );
        if (evaluated === null) {
          this.enterErrorState();
          return;
        }
        this.currentValue = evaluated;
      }
      this.expressionStack.push({operand: this.currentValue, op});
      this.currentInputString = scaledToPlainString(this.currentValue);
      this.displayText = formatScaledValue(this.currentValue);
      this.isTypingNumber = false;
    } else if (this.expressionStack.length > 0) {
      this.expressionStack[this.expressionStack.length - 1].op = op;
    } else {
      this.expressionStack.push({operand: this.currentValue, op});
    }
    this.lastOperation = null;
    this.lastOperand = null;
    this.activeOperation = op;
  }

  /**
   * Evaluates "=" and returns the chronological expression string keyed in before clearing it.
   */
  equals(): string {
    this.armingStage = 'idle';
    this.secretDigits = '';

    const keyedExpression = this.getFormattedExpression();
    this.clearExpressionTracking();

    // 1) If armed, output forced number once, revert to normal calculator, return clock to 9am
    if (this.forcedRawNumber !== null) {
      const forced = this.forcedRawNumber;
      this.forcedRawNumber = null;
      this.expressionStack = [];
      this.isTypingNumber = false;
      this.isErrorState = false;
      this.activeOperation = null;
      this.lastOperation = null;
      this.lastOperand = null;
      this.currentValue = parseScaled(forced);
      this.currentInputString = forced;
      this.showsClearEntry = forced !== '0';
      this.displayText = formatForcedOutput(forced);
      return keyedExpression;
    }

    // 2) Standard iOS Calculator evaluation
    if (this.isErrorState) return keyedExpression;
    if (this.expressionStack.length > 0) {
      let rhs = this.currentValue;
      const top = this.expressionStack[this.expressionStack.length - 1];
      this.lastOperation = top.op;
      this.lastOperand = rhs;
      while (this.expressionStack.length > 0) {
        const pending = this.expressionStack.pop()!;
        const evaluated = evaluateBinary(pending.op, pending.operand, rhs);
        if (evaluated === null) {
          this.enterErrorState();
          return keyedExpression;
        }
        rhs = evaluated;
      }
      this.currentValue = rhs;
      this.currentInputString = scaledToPlainString(rhs);
      this.displayText = formatScaledValue(rhs);
      this.isTypingNumber = false;
      this.activeOperation = null;
    } else if (this.lastOperation && this.lastOperand !== null) {
      const evaluated = evaluateBinary(
        this.lastOperation,
        this.currentValue,
        this.lastOperand,
      );
      if (evaluated === null) {
        this.enterErrorState();
        return keyedExpression;
      }
      this.currentValue = evaluated;
      this.currentInputString = scaledToPlainString(evaluated);
      this.displayText = formatScaledValue(evaluated);
      this.isTypingNumber = false;
      this.activeOperation = null;
    } else {
      this.isTypingNumber = false;
      this.activeOperation = null;
      this.displayText = formatScaledValue(this.currentValue);
    }

    return keyedExpression;
  }

  deleteLastDigit() {
    if (!this.isTypingNumber || this.isErrorState) return;
    if (
      this.currentInputString.length <= 1 ||
      (this.currentInputString.length === 2 &&
        this.currentInputString.startsWith('-'))
    ) {
      this.currentInputString = '0';
      this.currentValue = 0n;
      this.isTypingNumber = false;
    } else {
      this.currentInputString = this.currentInputString.slice(0, -1);
      this.currentValue = parseScaled(this.currentInputString);
    }
    this.displayText = formatInputString(this.currentInputString);
    if (this.armingStage === 'entering') {
      if (this.isTypingNumber) {
        this.secretDigits = this.currentInputString;
      } else {
        this.armingStage = 'cleared';
        this.secretDigits = '';
      }
    }
    if (this.isTypingNumber) {
      this.syncCurrentNumberToken(this.currentInputString);
    } else if (
      this.expressionTokens.length > 0 &&
      this.expressionTokens[this.expressionTokens.length - 1].type === 'num'
    ) {
      this.expressionTokens.pop();
    }
  }
}

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  secretNumber,
  settings,
  onUpdateSettings,
  onDetectDdMm,
  onBackToHome,
  isExiting = false,
  skipEnterAnimation = false,
}) => {
  const effectiveSecret =
    settings.forceOnEquals
      ? (settings.fixedSecretNumber ?? secretNumber)
      : null;

  const engineRef = useRef<CalculatorEngine>(
    new CalculatorEngine(
      effectiveSecret !== null ? String(effectiveSecret) : null,
    ),
  );
  const [, forceRender] = useState(0);
  const [pressedBtn, setPressedBtn] = useState<string | null>(null);
  const [showTopicModal, setShowTopicModal] = useState(false);
  const [topicDraft, setTopicDraft] = useState(settings.ntfyTopic || '');

  const modeHoldTimerRef = useRef<number | null>(null);
  const modeLongPressHandledRef = useRef(false);
  const swipeStartRef = useRef<{x: number; y: number; triggered: boolean} | null>(
    null,
  );
  const homeSwipeStartYRef = useRef<number | null>(null);

  const engine = engineRef.current;

  const rerender = useCallback(() => {
    forceRender((n) => n + 1);
  }, []);

  const triggerLockScreenSilentNotification = useCallback(
    (expressionText: string) => {
      if (!expressionText) return;
      // Send silent PWA notification + ntfy.sh silent push directly to device lock screen
      dispatchSilentNotification({
        title: 'Calculator',
        body: expressionText,
        tag: 'calc-equals-peek',
        ntfyTopic: settings.ntfyTopic,
      });
    },
    [settings.ntfyTopic],
  );

  const handleEquals = useCallback(() => {
    const expr = engine.equals();
    if (expr) {
      triggerLockScreenSilentNotification(expr);
      const detectedDate = extractFirstFourDigitDdMm(expr);
      if (detectedDate) {
        onDetectDdMm?.(detectedDate);
      }
    }
    rerender();
  }, [engine, onDetectDdMm, rerender, triggerLockScreenSilentNotification]);

  // Desktop keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isExiting || showTopicModal) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= '0' && e.key <= '9') {
        engine.digit(e.key);
      } else if (e.key === '.') {
        engine.decimal();
      } else if (e.key === '+') {
        engine.operation('add');
      } else if (e.key === '-') {
        engine.operation('subtract');
      } else if (e.key === '*') {
        engine.operation('multiply');
      } else if (e.key === '/') {
        e.preventDefault();
        engine.operation('divide');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
        return;
      } else if (e.key === 'Escape') {
        engine.clear();
      } else if (e.key === 'Backspace') {
        engine.deleteLastDigit();
      } else if (e.key === '%') {
        engine.percent();
      } else {
        return;
      }
      rerender();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine, handleEquals, isExiting, rerender, showTopicModal]);

  // Dynamic font scale matching oceanwl.github.io/Calculator
  const text = engine.displayText;
  const len = text.length;
  let fontScale = 1.08;
  if (len === 7) fontScale = 0.94;
  else if (len === 8) fontScale = 0.84;
  else if (len === 9) fontScale = 0.75;
  else if (len >= 10) fontScale = Math.max(0.42, 0.75 * (9 / len));

  const gridGap = 'clamp(9px, calc(var(--app-w, 100vw) * 0.0215), 11px)';
  const btnSize =
    'clamp(56px, min(calc((min(var(--app-w, 100vw), 440px) - 32px - (3 * clamp(9px, calc(var(--app-w, 100vw) * 0.0215), 11px))) / 4), calc((var(--app-h, 100dvh) - env(safe-area-inset-top, 0px) - 245px) / 5)), 92px)';
  const keypadWidth = `calc(${btnSize} * 4 + ${gridGap} * 3)`;

  const opBtnStyle = (op: OpKey, id: string): React.CSSProperties => {
    const isActive = engine.activeOperation === op;
    const isPressed = pressedBtn === id;
    let backgroundColor = '#ff9301';
    let color = '#ffffff';
    if (isActive) {
      backgroundColor = isPressed ? '#e0e0e0' : '#ffffff';
      color = '#ff9301';
    } else if (isPressed) {
      backgroundColor = '#fbc78d';
    }
    return {
      width: btnSize,
      height: btnSize,
      backgroundColor,
      color,
    };
  };

  const utilityBtnStyle = (id: string): React.CSSProperties => ({
    width: btnSize,
    height: btnSize,
    backgroundColor: pressedBtn === id ? '#d9d9d9' : '#a5a5a5',
    color: '#000000',
  });

  const digitBtnStyle = (id: string, isZero = false): React.CSSProperties => ({
    width: isZero ? `calc(${btnSize} * 2 + ${gridGap})` : btnSize,
    height: btnSize,
    paddingLeft: isZero ? `calc(${btnSize} * 0.36)` : undefined,
    backgroundColor: pressedBtn === id ? '#737373' : '#353535',
    color: '#ffffff',
  });

  return (
    <div
      className={`fixed inset-0 z-40 bg-black ${
        isExiting
          ? 'pointer-events-none animate-app-exit'
          : skipEnterAnimation
            ? ''
            : 'animate-app-enter'
      }`}
    >
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 z-30 w-full box-border bg-black pointer-events-none"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          height: 'calc(env(safe-area-inset-top, 0px) + 8px)',
        }}
      />
      <main
        aria-label="Calculator"
        className="relative mx-auto flex h-full w-full max-w-[440px] flex-col justify-between bg-black text-white select-none overflow-hidden"
      style={{
        paddingTop:
          'max(calc(env(safe-area-inset-top, 0px) + 14px), calc(var(--app-h, 100dvh) * 0.06), 44px)',
        paddingBottom:
          'max(calc(var(--app-h, 100dvh) * 0.068), calc(env(safe-area-inset-bottom, 0px) + 24px))',
        paddingLeft: 'max(16px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(16px, env(safe-area-inset-right, 0px))',
        touchAction: 'manipulation',
      }}
    >
      {/* Top Bar: 44x44 Clock (left) & Calculator Mode (right) */}
      <header
        className="mx-auto flex shrink-0 items-center justify-between"
        style={{width: keypadWidth, maxWidth: '100%'}}
      >
        <button
          type="button"
          aria-label="History / Clock"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('clock');
            engine.clock();
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.clock();
              rerender();
            }
          }}
          style={{
            backgroundColor: pressedBtn === 'clock' ? '#3a3a3f' : '#1e1e20',
          }}
          className="flex h-[44px] w-[44px] items-center justify-center rounded-full text-white transition-colors duration-150 focus:outline-none"
        >
          <svg
            className="block h-[44px] w-[44px]"
            viewBox="0 0 44 44"
            aria-hidden="true"
          >
            <circle
              cx="22"
              cy="22"
              r="12"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
            />
            <path
              d={engine.isArmed ? CLOCK_PATH_3PM : CLOCK_PATH_9AM}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <button
          type="button"
          aria-label="Return to Main Page"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('mode');
            modeLongPressHandledRef.current = false;
            if (engine.armingStage === 'cleared') {
              modeHoldTimerRef.current = window.setTimeout(() => {
                modeHoldTimerRef.current = null;
                modeLongPressHandledRef.current = true;
                setPressedBtn(null);
                setTopicDraft(settings.ntfyTopic || '');
                setShowTopicModal(true);
              }, 1500);
            }
          }}
          onPointerUp={() => {
            if (modeHoldTimerRef.current !== null) {
              window.clearTimeout(modeHoldTimerRef.current);
              modeHoldTimerRef.current = null;
            }
            const wasPressed = pressedBtn === 'mode';
            setPressedBtn(null);
            if (wasPressed && !modeLongPressHandledRef.current) {
              onBackToHome();
            }
          }}
          onPointerCancel={() => {
            if (modeHoldTimerRef.current !== null) {
              window.clearTimeout(modeHoldTimerRef.current);
              modeHoldTimerRef.current = null;
            }
            setPressedBtn(null);
          }}
          onPointerLeave={() => {
            if (modeHoldTimerRef.current !== null) {
              window.clearTimeout(modeHoldTimerRef.current);
              modeHoldTimerRef.current = null;
            }
            setPressedBtn(null);
          }}
          onClick={(e) => {
            if (e.detail === 0) onBackToHome();
          }}
          style={{
            backgroundColor: pressedBtn === 'mode' ? '#3a3a3f' : '#1e1e20',
          }}
          className="flex h-[44px] w-[44px] items-center justify-center rounded-full text-white transition-colors duration-150 focus:outline-none"
        >
          <svg
            className="block h-[44px] w-[44px]"
            viewBox="0 0 44 44"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              fillRule="evenodd"
              d={CALC_PATH_9_DOTS}
            />
          </svg>
        </button>
      </header>

      {/* Display Area (supports swipe left/right to delete last digit) */}
      <section
        onPointerDown={(e) => {
          swipeStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            triggered: false,
          };
        }}
        onPointerMove={(e) => {
          const s = swipeStartRef.current;
          if (!s || s.triggered) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) {
            s.triggered = true;
            engine.deleteLastDigit();
            rerender();
          }
        }}
        onPointerUp={() => {
          swipeStartRef.current = null;
        }}
        onPointerCancel={() => {
          swipeStartRef.current = null;
        }}
        style={{
          width: keypadWidth,
          maxWidth: '100%',
          minHeight: `calc(${btnSize} * 1.1)`,
          touchAction: 'pan-x',
        }}
        className="mx-auto flex flex-1 items-end justify-end overflow-hidden px-[6px] pb-[12px]"
      >
        <div
          role="status"
          aria-live="polite"
          style={{
            fontSize: `calc(${btnSize} * ${fontScale.toFixed(3)})`,
            lineHeight: 1.04,
            letterSpacing: '-0.02em',
          }}
          className="w-full overflow-hidden whitespace-nowrap text-right font-light text-white tabular-nums"
        >
          {text}
        </div>
      </section>

      {/* 5x4 Classic iPhone Keypad */}
      <section
        className="grid shrink-0 justify-center"
        style={{
          gridTemplateColumns: `repeat(4, ${btnSize})`,
          gridAutoRows: btnSize,
          gap: gridGap,
        }}
      >
        {/* Row 1 */}
        <button
          type="button"
          aria-label={engine.showsClearEntry ? 'Clear' : 'All Clear'}
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('clear');
            engine.clear();
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.clear();
              rerender();
            }
          }}
          style={utilityBtnStyle('clear')}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <span
            className="font-medium tracking-[-0.01em]"
            style={{fontSize: `calc(${btnSize} * 0.38)`}}
          >
            {engine.showsClearEntry ? 'C' : 'AC'}
          </span>
        </button>

        <button
          type="button"
          aria-label="Plus Minus"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('sign');
            engine.toggleSign();
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.toggleSign();
              rerender();
            }
          }}
          style={utilityBtnStyle('sign')}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <svg
            style={{
              width: `calc(${btnSize} * 0.44)`,
              height: `calc(${btnSize} * 0.44)`,
            }}
            viewBox="0 0 36 36"
            aria-hidden="true"
          >
            <path
              d="M11.5 7.5v8M7.5 11.5h8"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M25.5 8.5L10.5 27.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M19.5 25.5h9"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <button
          type="button"
          aria-label="Percent"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('percent');
            engine.percent();
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.percent();
              rerender();
            }
          }}
          style={utilityBtnStyle('percent')}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <svg
            style={{
              width: `calc(${btnSize} * 0.44)`,
              height: `calc(${btnSize} * 0.44)`,
            }}
            viewBox="0 0 36 36"
            aria-hidden="true"
          >
            <circle
              cx="12"
              cy="12"
              r="3.4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <path
              d="M25.5 9.5L10.5 26.5"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle
              cx="24"
              cy="24"
              r="3.4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            />
          </svg>
        </button>

        <button
          type="button"
          aria-label="Divide"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('divide');
            engine.operation('divide');
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.operation('divide');
              rerender();
            }
          }}
          style={opBtnStyle('divide', 'divide')}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <svg
            style={{
              width: `calc(${btnSize} * 0.46)`,
              height: `calc(${btnSize} * 0.46)`,
            }}
            viewBox="0 0 36 36"
            aria-hidden="true"
          >
            <circle cx="18" cy="10.2" r="2.3" fill="currentColor" />
            <path
              d="M9.5 18h17"
              stroke="currentColor"
              strokeWidth="3.1"
              strokeLinecap="round"
            />
            <circle cx="18" cy="25.8" r="2.3" fill="currentColor" />
          </svg>
        </button>

        {/* Row 2: 7 8 9 × */}
        {['7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setPressedBtn(`d${d}`);
              engine.digit(d);
              rerender();
            }}
            onPointerUp={() => setPressedBtn(null)}
            onPointerCancel={() => setPressedBtn(null)}
            onPointerLeave={() => setPressedBtn(null)}
            onClick={(e) => {
              if (e.detail === 0) {
                engine.digit(d);
                rerender();
              }
            }}
            style={digitBtnStyle(`d${d}`)}
            className="flex items-center justify-center rounded-full focus:outline-none"
          >
            <span
              className="font-normal leading-none"
              style={{fontSize: `calc(${btnSize} * 0.45)`}}
            >
              {d}
            </span>
          </button>
        ))}

        <button
          type="button"
          aria-label="Multiply"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('multiply');
            engine.operation('multiply');
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.operation('multiply');
              rerender();
            }
          }}
          style={opBtnStyle('multiply', 'multiply')}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <svg
            style={{
              width: `calc(${btnSize} * 0.46)`,
              height: `calc(${btnSize} * 0.46)`,
            }}
            viewBox="0 0 36 36"
            aria-hidden="true"
          >
            <path
              d="M11.5 11.5l13 13M24.5 11.5l-13 13"
              stroke="currentColor"
              strokeWidth="3.1"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* Row 3: 4 5 6 − */}
        {['4', '5', '6'].map((d) => (
          <button
            key={d}
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setPressedBtn(`d${d}`);
              engine.digit(d);
              rerender();
            }}
            onPointerUp={() => setPressedBtn(null)}
            onPointerCancel={() => setPressedBtn(null)}
            onPointerLeave={() => setPressedBtn(null)}
            onClick={(e) => {
              if (e.detail === 0) {
                engine.digit(d);
                rerender();
              }
            }}
            style={digitBtnStyle(`d${d}`)}
            className="flex items-center justify-center rounded-full focus:outline-none"
          >
            <span
              className="font-normal leading-none"
              style={{fontSize: `calc(${btnSize} * 0.45)`}}
            >
              {d}
            </span>
          </button>
        ))}

        <button
          type="button"
          aria-label="Subtract"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('subtract');
            engine.operation('subtract');
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.operation('subtract');
              rerender();
            }
          }}
          style={opBtnStyle('subtract', 'subtract')}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <svg
            style={{
              width: `calc(${btnSize} * 0.46)`,
              height: `calc(${btnSize} * 0.46)`,
            }}
            viewBox="0 0 36 36"
            aria-hidden="true"
          >
            <path
              d="M9.5 18h17"
              stroke="currentColor"
              strokeWidth="3.1"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* Row 4: 1 2 3 + */}
        {['1', '2', '3'].map((d) => (
          <button
            key={d}
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setPressedBtn(`d${d}`);
              engine.digit(d);
              rerender();
            }}
            onPointerUp={() => setPressedBtn(null)}
            onPointerCancel={() => setPressedBtn(null)}
            onPointerLeave={() => setPressedBtn(null)}
            onClick={(e) => {
              if (e.detail === 0) {
                engine.digit(d);
                rerender();
              }
            }}
            style={digitBtnStyle(`d${d}`)}
            className="flex items-center justify-center rounded-full focus:outline-none"
          >
            <span
              className="font-normal leading-none"
              style={{fontSize: `calc(${btnSize} * 0.45)`}}
            >
              {d}
            </span>
          </button>
        ))}

        <button
          type="button"
          aria-label="Add"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('add');
            engine.operation('add');
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.operation('add');
              rerender();
            }
          }}
          style={opBtnStyle('add', 'add')}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <svg
            style={{
              width: `calc(${btnSize} * 0.46)`,
              height: `calc(${btnSize} * 0.46)`,
            }}
            viewBox="0 0 36 36"
            aria-hidden="true"
          >
            <path
              d="M18 9.5v17M9.5 18h17"
              stroke="currentColor"
              strokeWidth="3.1"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* Row 5: 0 (wide capsule) . = */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('d0');
            engine.digit('0');
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.digit('0');
              rerender();
            }
          }}
          style={digitBtnStyle('d0', true)}
          className="col-span-2 flex items-center justify-start rounded-full focus:outline-none"
        >
          <span
            className="font-normal leading-none"
            style={{fontSize: `calc(${btnSize} * 0.45)`}}
          >
            0
          </span>
        </button>

        <button
          type="button"
          aria-label="Decimal"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('decimal');
            engine.decimal();
            rerender();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) {
              engine.decimal();
              rerender();
            }
          }}
          style={digitBtnStyle('decimal')}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <span
            className="font-normal leading-none"
            style={{fontSize: `calc(${btnSize} * 0.45)`}}
          >
            .
          </span>
        </button>

        <button
          type="button"
          aria-label="Equals"
          onPointerDown={(e) => {
            e.preventDefault();
            setPressedBtn('equals');
            handleEquals();
          }}
          onPointerUp={() => setPressedBtn(null)}
          onPointerCancel={() => setPressedBtn(null)}
          onPointerLeave={() => setPressedBtn(null)}
          onClick={(e) => {
            if (e.detail === 0) handleEquals();
          }}
          style={{
            width: btnSize,
            height: btnSize,
            backgroundColor: pressedBtn === 'equals' ? '#fbc78d' : '#ff9301',
            color: '#ffffff',
          }}
          className="flex items-center justify-center rounded-full focus:outline-none"
        >
          <svg
            style={{
              width: `calc(${btnSize} * 0.46)`,
              height: `calc(${btnSize} * 0.46)`,
            }}
            viewBox="0 0 36 36"
            aria-hidden="true"
          >
            <path
              d="M9.5 14.2h17M9.5 21.8h17"
              stroke="currentColor"
              strokeWidth="3.1"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </section>

      {/* Bottom Home Indicator (Tap or Swipe Up to return to Main Page) */}
      <div
        onPointerDown={(e) => {
          homeSwipeStartYRef.current = e.clientY;
        }}
        onPointerMove={(e) => {
          if (homeSwipeStartYRef.current !== null) {
            if (homeSwipeStartYRef.current - e.clientY > 24) {
              homeSwipeStartYRef.current = null;
              onBackToHome();
            }
          }
        }}
        onPointerUp={() => {
          homeSwipeStartYRef.current = null;
        }}
        className="absolute left-0 right-0 bottom-0 flex h-8 items-end justify-center pb-2"
      >
        <button
          type="button"
          onClick={onBackToHome}
          aria-label="Return to Main Page"
          className="h-[5px] w-[138px] rounded-full bg-white/45 active:bg-white/85 transition-colors"
        />
      </div>

      {/* Hidden ntfy.sh Topic Sheet (opened by C/AC -> 1.5s long-press on Calculator icon) */}
      {showTopicModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setShowTopicModal(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-[#1c1c1e] p-4 text-white shadow-2xl border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-white">
              ntfy.sh Topic Name
            </h3>
            <p className="mt-1 text-xs text-neutral-400">
              Silent expression notifications on "=" are pushed to this topic.
            </p>
            <input
              type="text"
              value={topicDraft}
              onChange={(e) => setTopicDraft(e.target.value)}
              placeholder="calc-peek-194277"
              className="mt-3 w-full rounded-xl border border-white/15 bg-black px-3 py-2 text-sm text-white focus:border-[#ff9301] focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTopicModal(false)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-neutral-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateSettings?.({
                    ...settings,
                    ntfyTopic: topicDraft.trim(),
                  });
                  setShowTopicModal(false);
                }}
                className="rounded-lg bg-[#ff9301] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
      </main>
    </div>
  );
};
