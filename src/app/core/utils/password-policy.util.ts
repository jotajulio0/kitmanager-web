import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const PORTAL_PASSWORD_MIN_LENGTH = 10;
export const PORTAL_PASSWORD_MAX_LENGTH = 128;

export interface PasswordStrengthState {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasDigit: boolean;
}

export function evaluatePasswordStrength(value: string): PasswordStrengthState {
  return {
    minLength: value.length >= PORTAL_PASSWORD_MIN_LENGTH,
    hasUpper: /[A-Z]/.test(value),
    hasLower: /[a-z]/.test(value),
    hasDigit: /\d/.test(value),
  };
}

/**
 * Enforces the backend Tenant Portal password policy:
 * minimum 10 characters, at least 1 uppercase letter, 1 lowercase letter, and 1 digit.
 */
export function strongPortalPasswordValidator(): ValidatorFn {
  return (control: AbstractControl<string>): ValidationErrors | null => {
    const value = control.value ?? '';
    if (!value) {
      return null;
    }

    const strength = evaluatePasswordStrength(value);
    const errors: ValidationErrors = {};

    if (!strength.minLength) {
      errors['minLength'] = true;
    }
    if (!strength.hasUpper) {
      errors['missingUpper'] = true;
    }
    if (!strength.hasLower) {
      errors['missingLower'] = true;
    }
    if (!strength.hasDigit) {
      errors['missingDigit'] = true;
    }

    return Object.keys(errors).length > 0 ? { weakPassword: errors } : null;
  };
}

const UPPER_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER_CHARS = 'abcdefghijkmnopqrstuvwxyz';
const DIGIT_CHARS = '23456789';
const SYMBOL_CHARS = '!@#$%&*?-_';
const ALL_CHARS = UPPER_CHARS + LOWER_CHARS + DIGIT_CHARS + SYMBOL_CHARS;

function randomIndex(maxExclusive: number): number {
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  let value = 0;
  do {
    globalThis.crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % maxExclusive;
}

/**
 * Generates a cryptographically strong temporary password using Web Crypto
 * `crypto.getRandomValues`, guaranteed to include uppercase, lowercase, digit,
 * and symbol characters.
 */
export function generateSecureTemporaryPassword(length = 14): string {
  const targetLength = Math.max(length, PORTAL_PASSWORD_MIN_LENGTH);
  const chars: string[] = [
    UPPER_CHARS[randomIndex(UPPER_CHARS.length)],
    LOWER_CHARS[randomIndex(LOWER_CHARS.length)],
    DIGIT_CHARS[randomIndex(DIGIT_CHARS.length)],
    SYMBOL_CHARS[randomIndex(SYMBOL_CHARS.length)],
  ];

  while (chars.length < targetLength) {
    chars.push(ALL_CHARS[randomIndex(ALL_CHARS.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}
