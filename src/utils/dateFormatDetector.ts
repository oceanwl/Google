import type {CalendarClockOverride} from '../types';

const DAYS_IN_MONTH = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * Validates whether an exact 4-digit string matches DDMM (Day 01-31, Month 01-12).
 */
export function parseDdMmFourDigits(
  digits: string,
): CalendarClockOverride | null {
  if (!/^\d{4}$/.test(digits)) return null;

  const day = parseInt(digits.slice(0, 2), 10);
  const month = parseInt(digits.slice(2, 4), 10);

  if (month < 1 || month > 12 || day < 1) return null;
  if (day > DAYS_IN_MONTH[month]) return null;

  return {day, month};
}

/**
 * Finds the first 4-digit number at the start of the sequence or between
 * mathematical operators / whitespace and checks whether it fits DDMM format.
 * Only that first 4-digit number is analyzed.
 */
export function extractFirstFourDigitDdMm(
  input: string,
): CalendarClockOverride | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const tokens = trimmed.split(/[\s+\-×÷*/=()]+/).filter(Boolean);
  const firstFourDigitToken = tokens.find((token) => /^\d{4}$/.test(token));
  if (!firstFourDigitToken) return null;

  return parseDdMmFourDigits(firstFourDigitToken);
}
