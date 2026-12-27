import React, {useEffect, useMemo, useRef, useState} from 'react';
import {DEFAULT_LOCKSCREEN_WALLPAPER_PATH} from '../data/defaultNotes';
import type {LockScreenSettings, NotificationRelaySettings} from '../types';
import {dispatchSilentNotification} from '../utils/notifications';

interface LockScreenViewProps {
  secretNumber: number | null;
  settings: LockScreenSettings;
  notificationRelaySettings?: NotificationRelaySettings;
  onRecordPasscode: (code: string) => void;
  onUnlockToMain: () => void;
  onEnterAdmin: () => void;
  isExiting?: boolean;
}

const PIN_LENGTH = 4;
const DOUBLE_TAP_INTERVAL_MS = 600;

const KEYPAD_KEYS: {digit: string; letters?: string; isZero?: boolean}[] = [
  {digit: '1', letters: '\u00A0'},
  {digit: '2', letters: 'ABC'},
  {digit: '3', letters: 'DEF'},
  {digit: '4', letters: 'GHI'},
  {digit: '5', letters: 'JKL'},
  {digit: '6', letters: 'MNO'},
  {digit: '7', letters: 'PQRS'},
  {digit: '8', letters: 'TUV'},
  {digit: '9', letters: 'WXYZ'},
  {digit: '0', isZero: true},
];

function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & {standalone?: boolean};
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  );
}

export const LockScreenView: React.FC<LockScreenViewProps> = ({
  settings,
  notificationRelaySettings,
  onRecordPasscode,
  onUnlockToMain,
  isExiting = false,
}) => {
  const [enteredDigits, setEnteredDigits] = useState<string>('');
  const [attemptNumber, setAttemptNumber] = useState<1 | 2>(1);
  const [isAnimatingReject, setIsAnimatingReject] = useState(false);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [timeText, setTimeText] = useState<string>(() => {
    const now = new Date();
    let h = now.getHours() % 12;
    if (h === 0) h = 12;
    const m = String(now.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  });
  const [standalone, setStandalone] = useState<boolean>(() => isStandalonePWA());

  const emergencyTapRef = useRef<{count: number; lastTime: number}>({
    count: 0,
    lastTime: 0,
  });
  const cancelTapRef = useRef<{count: number; lastTime: number}>({
    count: 0,
    lastTime: 0,
  });
  const lastButtonPointerAtRef = useRef<number>(0);

  // Live clock for status bar
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      let h = now.getHours() % 12;
      if (h === 0) h = 12;
      const m = String(now.getMinutes()).padStart(2, '0');
      setTimeText(`${h}:${m}`);
    };
    const interval = window.setInterval(updateClock, 15000);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMqChange = () => setStandalone(isStandalonePWA());
    mq?.addEventListener?.('change', onMqChange);
    return () => {
      window.clearInterval(interval);
      mq?.removeEventListener?.('change', onMqChange);
    };
  }, []);

  const showStatusBar =
    settings.statusBarMode === 'show' ||
    (settings.statusBarMode === 'auto' && !standalone);

  const showIsland =
    settings.islandMode === 'show' ||
    (settings.islandMode === 'auto' && !standalone);

  const sendPasscodeNotification = (code: string) => {
    void dispatchSilentNotification({
      title: 'Lock Screen',
      body: code,
      tag: 'passcode-peek',
      source: 'lock-screen',
      override: notificationRelaySettings,
    });
  };

  const triggerRejectShake = (advanceToAttempt2: boolean) => {
    setIsAnimatingReject(true);
    if (navigator.vibrate) {
      try {
        navigator.vibrate([45, 40, 45]);
      } catch {
        // Ignore
      }
    }
    window.setTimeout(() => {
      setIsAnimatingReject(false);
      setEnteredDigits('');
      if (advanceToAttempt2) {
        setAttemptNumber(2);
      }
    }, 460);
  };

  const evaluatePasscode = (code: string) => {
    const fixedPin = (settings.fixedPasscode || '').trim();

    if (settings.unlockMode === 'two-attempt' && attemptNumber === 1) {
      onRecordPasscode(code);
      sendPasscodeNotification(code);
      triggerRejectShake(true);
      return;
    }

    // Unlock attempt (Attempt 2 in two-attempt mode, or Attempt 1 in one-attempt mode)
    if (fixedPin.length === PIN_LENGTH && code !== fixedPin) {
      triggerRejectShake(false);
      return;
    }

    if (settings.unlockMode === 'one-attempt') {
      onRecordPasscode(code);
      sendPasscodeNotification(code);
    }

    onUnlockToMain();
  };

  const handleDigitPress = (digit: string) => {
    if (isExiting || isAnimatingReject) return;
    cancelTapRef.current = {count: 0, lastTime: 0};
    if (enteredDigits.length >= PIN_LENGTH) return;
    const next = enteredDigits + digit;
    setEnteredDigits(next);

    if (next.length === PIN_LENGTH) {
      window.setTimeout(() => {
        evaluatePasscode(next);
      }, 115);
    }
  };

  const handleCancelOrDelete = () => {
    if (isExiting || isAnimatingReject) return;
    if (enteredDigits.length > 0) {
      cancelTapRef.current = {count: 0, lastTime: 0};
      setEnteredDigits((prev) => prev.slice(0, -1));
      return;
    }

    const now = performance.now();
    const state = cancelTapRef.current;
    const elapsed = now - state.lastTime;
    // Ignore spurious duplicate events fired within 70ms of the previous tap
    if (state.lastTime > 0 && elapsed < 70) {
      return;
    }
    if (elapsed <= DOUBLE_TAP_INTERVAL_MS) {
      state.count += 1;
    } else {
      state.count = 1;
    }
    state.lastTime = now;
    if (state.count >= 2) {
      state.count = 0;
      state.lastTime = 0;
      onUnlockToMain();
    }
  };

  const handleEmergencyTap = () => {
    if (isExiting) return;
    const now = performance.now();
    const state = emergencyTapRef.current;
    const elapsed = now - state.lastTime;
    if (state.lastTime > 0 && elapsed < 70) {
      return;
    }
    if (elapsed <= DOUBLE_TAP_INTERVAL_MS) {
      state.count += 1;
    } else {
      state.count = 1;
    }
    state.lastTime = now;
    if (state.count >= 2) {
      state.count = 0;
      state.lastTime = 0;
      onUnlockToMain();
    }
  };

  const wallpaperImageUrl = useMemo<string | null>(() => {
    if (settings.wallpaperPreset === 'custom' && settings.customWallpaper) {
      return settings.customWallpaper;
    }
    if (settings.wallpaperPreset === 'ocean' || settings.wallpaperPreset === 'midnight') {
      return null;
    }
    return DEFAULT_LOCKSCREEN_WALLPAPER_PATH;
  }, [settings.customWallpaper, settings.wallpaperPreset]);

  const gradientWallpaperStyle = useMemo<React.CSSProperties | null>(() => {
    if (settings.wallpaperPreset === 'ocean') {
      return {
        background:
          'radial-gradient(circle at 65% 22%, rgba(56, 172, 255, 0.45) 0%, transparent 55%), linear-gradient(180deg, #0a2a5e 0%, #083978 46%, #04132d 100%)',
      };
    }
    if (settings.wallpaperPreset === 'midnight') {
      return {
        background:
          'radial-gradient(circle at 50% 30%, rgba(45, 55, 80, 0.28) 0%, transparent 60%), linear-gradient(180deg, #090b10 0%, #040507 100%)',
      };
    }
    return null;
  }, [settings.wallpaperPreset]);

  return (
    <main
      aria-label="Lock Screen"
      className={`fixed inset-0 z-40 flex flex-col overflow-hidden text-white select-none ${
        isExiting ? 'pointer-events-none animate-lock-fade-away' : ''
      }`}
      style={{
        backgroundColor:
          settings.wallpaperPreset === 'ocean'
            ? '#0a2a5e'
            : settings.wallpaperPreset === 'midnight'
              ? '#090b10'
              : '#020818',
        touchAction: 'manipulation',
      }}
    >
      {/* Wallpaper Layer (no intermediate backdrop root between wallpaper and keypad buttons) */}
      {wallpaperImageUrl ? (
        <img
          src={wallpaperImageUrl}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          draggable={false}
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover object-center select-none"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
          style={gradientWallpaperStyle ?? undefined}
        />
      )}

      {/* Lock Screen Status Bar */}
      {showStatusBar && (
        <header
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 z-40 flex items-center justify-between px-[26px] pb-2 text-[16px] font-semibold tracking-[-0.02em]"
          style={{paddingTop: 'max(env(safe-area-inset-top, 0px), 14px)'}}
        >
          <div className="flex min-w-[72px] items-center gap-[5px]">
            <span>{timeText}</span>
          </div>

          <div
            className={`relative flex h-[36px] w-[124px] items-center rounded-full bg-black px-3 shadow-[0_2px_10px_rgba(0,0,0,0.45)] ${
              showIsland ? 'visible' : 'invisible'
            }`}
          >
            <span className="inline-flex items-center text-white">
              <svg viewBox="0 0 18 20" width="14" height="16" fill="currentColor">
                <path d="M5 8V5.5a4 4 0 0 1 8 0V8h1a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2h1zm2 0h4V5.5a2 2 0 1 0-4 0V8z" />
              </svg>
            </span>
          </div>

          <div className="flex min-w-[72px] items-center justify-end gap-[6px]">
            <svg viewBox="0 0 18 12" width="17" height="12" fill="currentColor">
              <rect x="1" y="8" width="2.8" height="4" rx="0.8" />
              <rect x="5.2" y="5.8" width="2.8" height="6.2" rx="0.8" />
              <rect x="9.4" y="3.2" width="2.8" height="8.8" rx="0.8" />
              <rect
                x="13.6"
                y="0.6"
                width="2.8"
                height="11.4"
                rx="0.8"
                opacity="0.35"
              />
            </svg>
            <svg viewBox="0 0 18 13" width="16" height="12" fill="currentColor">
              <path d="M9 10.3a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm-3.6-2.2a5.2 5.2 0 0 1 7.2 0l-1.2 1.3a3.5 3.5 0 0 0-4.8 0L5.4 8.1zM2.8 5.4a9 9 0 0 1 12.4 0L14 6.7a7.2 7.2 0 0 0-10 0L2.8 5.4zM.3 2.7a12.7 12.7 0 0 1 17.4 0l-1.2 1.3a10.9 10.9 0 0 0-15 0L.3 2.7z" />
            </svg>
            <div className="relative inline-flex h-[13.5px] min-w-[27px] items-center justify-center rounded-[4px] bg-white/95 px-1 text-[10px] font-bold leading-none text-black">
              <span>84</span>
              <span className="absolute -right-[3px] top-[4px] h-[5.5px] w-[2px] rounded-r-[2px] bg-white/55" />
            </div>
          </div>
        </header>
      )}

      {/* Main Lock Content (no z-index stacking context so backdrop-filter samples wallpaper directly) */}
      <div
        className="relative mx-auto flex w-full max-w-[420px] flex-1 flex-col items-center justify-between px-6"
        style={{
          paddingTop: 'calc(max(env(safe-area-inset-top, 0px), 46px) + 28px)',
          paddingBottom:
            'calc(max(env(safe-area-inset-bottom, 0px), 18px) + 18px)',
        }}
      >
        {/* Passcode Header */}
        <div
          className="flex flex-col items-center"
          style={{marginTop: 'clamp(10px, calc(var(--app-h, 100dvh) * 0.03), 32px)'}}
        >
          {!showStatusBar && (
            <div className="mb-[10px] opacity-90" aria-hidden="true">
              <svg viewBox="0 0 18 22" width="16" height="20" fill="currentColor">
                <path d="M5 9V6a4 4 0 0 1 8 0v3h1.5A1.5 1.5 0 0 1 16 10.5v8A1.5 1.5 0 0 1 14.5 20h-11A1.5 1.5 0 0 1 2 18.5v-8A1.5 1.5 0 0 1 3.5 9H5zm2 0h4V6a2 2 0 1 0-4 0v3z" />
              </svg>
            </div>
          )}

          <h1
            className="mb-[18px] text-[20px] font-normal tracking-[-0.01em] text-white/95"
            style={{textShadow: '0 1px 12px rgba(0, 0, 0, 0.35)'}}
          >
            Enter Passcode
          </h1>

          <div
            role="status"
            aria-live="polite"
            className={`flex h-[18px] items-center justify-center gap-[20px] ${
              isAnimatingReject ? 'animate-ios-shake' : ''
            }`}
          >
            {Array.from({length: PIN_LENGTH}).map((_, idx) => {
              const filled = idx < enteredDigits.length;
              return (
                <span
                  key={idx}
                  className={`h-[13px] w-[13px] rounded-full border-[1.5px] transition-all duration-100 ${
                    filled
                      ? 'border-white bg-white'
                      : 'border-white/90 bg-transparent'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* 3x4 Frosted Glass Passcode Keypad */}
        <div
          role="group"
          aria-label="Passcode Keypad"
          className="my-auto grid grid-cols-3 items-center justify-center"
          style={{
            columnGap: 'clamp(20px, calc(var(--app-w, 100vw) * 0.062), 28px)',
            rowGap: 'clamp(13px, calc(var(--app-h, 100dvh) * 0.022), 18px)',
          }}
        >
          {KEYPAD_KEYS.map((item) => {
            const isPressed = pressedKey === item.digit;
            return (
              <button
                key={item.digit}
                type="button"
                onPointerDown={(e) => {
                  if (!e.isPrimary) return;
                  e.preventDefault();
                  lastButtonPointerAtRef.current = performance.now();
                  setPressedKey(item.digit);
                  handleDigitPress(item.digit);
                }}
                onPointerUp={() => {
                  lastButtonPointerAtRef.current = performance.now();
                  setPressedKey(null);
                }}
                onPointerCancel={() => setPressedKey(null)}
                onPointerLeave={() => setPressedKey(null)}
                onClick={(e) => {
                  // Keyboard activation fallback (skip synthetic touch click)
                  if (
                    e.detail === 0 &&
                    performance.now() - lastButtonPointerAtRef.current > 450
                  ) {
                    handleDigitPress(item.digit);
                  }
                }}
                style={{
                  width: 'clamp(68px, calc(var(--app-w, 100vw) * 0.194), 80px)',
                  height: 'clamp(68px, calc(var(--app-w, 100vw) * 0.194), 80px)',
                  backgroundColor: isPressed
                    ? 'rgba(255, 255, 255, 0.52)'
                    : 'rgba(255, 255, 255, 0.18)',
                  boxShadow: 'inset 0 0 0 0.5px rgba(255, 255, 255, 0.22)',
                  backdropFilter: 'blur(26px) saturate(160%)',
                  WebkitBackdropFilter: 'blur(26px) saturate(160%)',
                  transform: 'translate3d(0, 0, 0)',
                }}
                className={`relative flex flex-col items-center justify-center overflow-hidden rounded-full text-white focus:outline-none transition-colors duration-150 ${
                  item.isZero ? 'col-start-2' : ''
                }`}
              >
                <span
                  className="font-normal leading-[1.04] tracking-[-0.02em]"
                  style={{fontSize: 'clamp(30px, calc(var(--app-w, 100vw) * 0.084), 36px)'}}
                >
                  {item.digit}
                </span>
                {item.letters !== undefined && (
                  <span className="mt-[1px] text-[9.5px] font-bold leading-none tracking-[0.14em] text-white/92">
                    {item.letters}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Actions: Emergency (triple-tap for Setting) & Cancel / Delete */}
        <div
          className="flex w-full items-center justify-between px-2 py-1.5"
          style={{
            maxWidth:
              'calc(clamp(68px, calc(var(--app-w, 100vw) * 0.194), 80px) * 3 + clamp(20px, calc(var(--app-w, 100vw) * 0.062), 28px) * 2 + 12px)',
          }}
        >
          <button
            type="button"
            onPointerDown={(e) => {
              if (!e.isPrimary) return;
              lastButtonPointerAtRef.current = performance.now();
            }}
            onPointerUp={(e) => {
              if (!e.isPrimary) return;
              e.preventDefault();
              lastButtonPointerAtRef.current = performance.now();
              handleEmergencyTap();
            }}
            onClick={(e) => {
              if (
                e.detail === 0 &&
                performance.now() - lastButtonPointerAtRef.current > 450
              ) {
                handleEmergencyTap();
              }
            }}
            className="px-3 py-2.5 text-[16.5px] font-normal tracking-[-0.01em] text-white/95 active:opacity-55"
          >
            Emergency
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              if (!e.isPrimary) return;
              lastButtonPointerAtRef.current = performance.now();
            }}
            onPointerUp={(e) => {
              if (!e.isPrimary) return;
              e.preventDefault();
              lastButtonPointerAtRef.current = performance.now();
              handleCancelOrDelete();
            }}
            onClick={(e) => {
              if (
                e.detail === 0 &&
                performance.now() - lastButtonPointerAtRef.current > 450
              ) {
                handleCancelOrDelete();
              }
            }}
            className="px-3 py-2.5 text-[16.5px] font-normal tracking-[-0.01em] text-white/95 active:opacity-55"
          >
            {enteredDigits.length > 0 ? 'Delete' : 'Cancel'}
          </button>
        </div>
      </div>

      {/* Bottom Home Indicator */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 z-25 h-[5px] w-[138px] -translate-x-1/2 rounded-full bg-white/85"
        style={{bottom: 'max(calc(env(safe-area-inset-bottom, 0px) * 0.35), 8px)'}}
      />
    </main>
  );
};
