import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export function digitsOnly(value: string | null | undefined): string {
  return value ? value.replace(/\D/g, '') : '';
}

export function isValidCpf(value: string | null | undefined): boolean {
  const digits = digitsOnly(value);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) {
    return false;
  }

  const calcDigit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i++) {
      sum += Number(digits[i]) * (length + 1 - i);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  return calcDigit(9) === Number(digits[9]) && calcDigit(10) === Number(digits[10]);
}

export function isValidCnpj(value: string | null | undefined): boolean {
  const digits = digitsOnly(value);
  if (digits.length !== 14 || /^(\d)\1{13}$/.test(digits)) {
    return false;
  }

  const calcDigit = (weights: readonly number[]): number => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += Number(digits[i]) * weights[i];
    }
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  const firstWeights = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
  const secondWeights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

  return calcDigit(firstWeights) === Number(digits[12]) && calcDigit(secondWeights) === Number(digits[13]);
}

export function isValidCpfOrCnpj(value: string | null | undefined): boolean {
  const digits = digitsOnly(value);
  if (digits.length === 11) {
    return isValidCpf(digits);
  }
  if (digits.length === 14) {
    return isValidCnpj(digits);
  }
  return false;
}

export const cpfValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const raw = typeof control.value === 'string' ? control.value : '';
  if (!digitsOnly(raw)) {
    return null;
  }
  return isValidCpf(raw) ? null : { invalidCpf: true };
};

export const cnpjValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const raw = typeof control.value === 'string' ? control.value : '';
  if (!digitsOnly(raw)) {
    return null;
  }
  return isValidCnpj(raw) ? null : { invalidCnpj: true };
};

export const cpfOrCnpjValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const raw = typeof control.value === 'string' ? control.value : '';
  if (!digitsOnly(raw)) {
    return null;
  }
  return isValidCpfOrCnpj(raw) ? null : { invalidCpfCnpj: true };
};

export function formatCpfCnpj(value: string | null | undefined): string {
  const digits = digitsOnly(value);
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }
  if (digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  }
  return value ?? '';
}

export function formatPhoneBr(value: string | null | undefined): string {
  let digits = digitsOnly(value);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6, 10)}`;
  }
  return value ?? '';
}

export function isValidBrazilianPhone(value: string | null | undefined): boolean {
  let digits = digitsOnly(value);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10 && digits.length !== 11) {
    return false;
  }
  if (/^(\d)\1+$/.test(digits)) {
    return false;
  }
  const ddd = digits.slice(0, 2);
  if (ddd[0] === '0' || ddd[1] === '0') {
    return false;
  }
  if (digits.length === 11 && digits[2] !== '9') {
    return false;
  }
  return true;
}

export const brazilianPhoneValidator: ValidatorFn = (
  control: AbstractControl
): ValidationErrors | null => {
  const raw = typeof control.value === 'string' ? control.value : '';
  if (!digitsOnly(raw)) {
    return null;
  }
  return isValidBrazilianPhone(raw) ? null : { invalidBrazilianPhone: true };
};
