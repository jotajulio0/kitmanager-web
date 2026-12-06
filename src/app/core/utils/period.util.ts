/**
 * Pure date-period (`YYYY-MM`), month-range validation, and zero-float decimal
 * percentage normalization utilities for Financial Intelligence & Lease Readjustment.
 */

const YEAR_MONTH_PREFIX_REGEX = /^(\d{4})-(\d{2})(?:-\d{2})?$/;

const PT_BR_MONTH_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

const PT_BR_MONTH_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export interface ParsedYearMonth {
  year: number;
  month: number; // 1..12
}

export interface NormalizedRateResult {
  valid: boolean;
  normalized: string | null;
  scaledMicros: number | null; // 1.00% = 10000
  isNegative: boolean;
  error?: string;
}

export function formatYearMonth(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function parseYearMonth(value: string | null | undefined): ParsedYearMonth | null {
  if (!value) {
    return null;
  }
  const match = value.trim().match(YEAR_MONTH_PREFIX_REGEX);
  if (!match) {
    return null;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  return { year, month };
}

/**
 * Converts a `YYYY-MM` or `YYYY-MM-DD` string into a local `Date` pinned to day 1
 * (noon) to avoid timezone day-shift bugs in PrimeNG DatePicker.
 */
export function yearMonthToDate(value: string | null | undefined): Date | null {
  const parsed = parseYearMonth(value);
  if (!parsed) {
    return null;
  }
  return new Date(parsed.year, parsed.month - 1, 1, 12, 0, 0, 0);
}

export function countInclusiveMonths(from: string, to: string): number | null {
  const start = parseYearMonth(from);
  const end = parseYearMonth(to);
  if (!start || !end) {
    return null;
  }
  return (end.year - start.year) * 12 + (end.month - start.month) + 1;
}

/**
 * Validates report `from` / `to` month range against backend rules:
 * years within 2000..2100, `from <= to`, and inclusive span <= `maxMonths` (24).
 * Returns a pt-BR validation message when invalid, or `null` when valid.
 */
export function validateReportMonthRange(
  from: string,
  to: string,
  maxMonths = 24
): string | null {
  const start = parseYearMonth(from);
  const end = parseYearMonth(to);
  if (!start || !end) {
    return 'Informe um período válido no formato AAAA-MM.';
  }

  if (start.year < 2000 || start.year > 2100 || end.year < 2000 || end.year > 2100) {
    return 'Informe um período ou ano válido (entre 2000 e 2100).';
  }

  const span = countInclusiveMonths(from, to);
  if (span === null || span <= 0) {
    return 'A competência inicial deve ser anterior ou igual à competência final.';
  }

  if (span > maxMonths) {
    return `O período selecionado não pode ultrapassar ${maxMonths} meses.`;
  }

  return null;
}

export function getTrailingMonthRange(
  months: number,
  anchor: Date = new Date()
): { from: string; to: string } {
  const clamped = Math.max(1, Math.min(24, Math.trunc(months)));
  const end = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12, 0, 0, 0);
  const start = new Date(anchor.getFullYear(), anchor.getMonth() - (clamped - 1), 1, 12, 0, 0, 0);
  return {
    from: formatYearMonth(start),
    to: formatYearMonth(end),
  };
}

export function getCurrentYearRange(anchor: Date = new Date()): { from: string; to: string } {
  const year = anchor.getFullYear();
  return {
    from: `${year}-01`,
    to: formatYearMonth(anchor),
  };
}

export function formatYearMonthPtBr(value: string | null | undefined): string {
  const parsed = parseYearMonth(value);
  if (!parsed) {
    return value ?? '—';
  }
  const monthShort = PT_BR_MONTH_SHORT[parsed.month - 1] ?? String(parsed.month).padStart(2, '0');
  return `${monthShort}/${parsed.year}`;
}

export function formatMonthNamePtBr(monthNumber: number): string {
  return PT_BR_MONTH_FULL[monthNumber - 1] ?? String(monthNumber);
}

export function formatPercentPtBr(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return `${value.toFixed(digits).replace('.', ',')}%`;
}

export function formatRateStringPtBr(rateStr: string | null | undefined): string {
  if (!rateStr) {
    return '0,00%';
  }
  return rateStr.trim().replace('.', ',');
}

const MIN_CUSTOM_RATE_MICROS = -500_000; // -50.0000%
const MAX_CUSTOM_RATE_MICROS = 2_000_000; // 200.0000%

/**
 * Normalizes a Brazilian or dot-decimal percentage input (e.g. `"4,50"`, `"-2,25"`, `"4.5"`)
 * into a backend-safe dot-decimal string (e.g. `"4.50"`, `"-2.25"`) using pure integer
 * micro-percent math (`1.00% = 10000`) to avoid IEEE-754 floating-point drift.
 */
export function normalizeCustomRatePercent(
  raw: string | null | undefined
): NormalizedRateResult {
  if (raw === null || raw === undefined || raw.trim() === '') {
    return {
      valid: false,
      normalized: null,
      scaledMicros: null,
      isNegative: false,
      error: 'Informe um percentual de reajuste.',
    };
  }

  let cleaned = raw.trim().replace(/\s+/g, '').replace(/%$/, '');
  if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  }

  // Reject multiple separators like "1.000,50" or "4,5,0"
  const commaCount = (cleaned.match(/,/g) ?? []).length;
  const dotCount = (cleaned.match(/\./g) ?? []).length;
  if (commaCount + dotCount > 1) {
    return {
      valid: false,
      normalized: null,
      scaledMicros: null,
      isNegative: false,
      error: 'Informe um percentual válido (ex.: 4,50 ou -2,00).',
    };
  }

  const dotted = cleaned.replace(',', '.');
  const match = dotted.match(/^(-)?(\d{1,3})(?:\.(\d{1,4}))?$/);
  if (!match) {
    return {
      valid: false,
      normalized: null,
      scaledMicros: null,
      isNegative: false,
      error: 'Informe um percentual válido com até 4 casas decimais (entre -50,00% e 200,00%).',
    };
  }

  const isNegSign = match[1] === '-';
  const intPart = Number.parseInt(match[2], 10);
  const fracRaw = match[3] ?? '';
  const fracPadded = fracRaw.padEnd(4, '0');
  const fracMicros = Number.parseInt(fracPadded, 10);

  const absMicros = intPart * 10_000 + fracMicros;
  const signedMicros = isNegSign && absMicros > 0 ? -absMicros : absMicros;

  if (signedMicros < MIN_CUSTOM_RATE_MICROS || signedMicros > MAX_CUSTOM_RATE_MICROS) {
    return {
      valid: false,
      normalized: null,
      scaledMicros: null,
      isNegative: signedMicros < 0,
      error: 'O percentual deve estar entre -50,00% e 200,00%.',
    };
  }

  const normalizedInt = String(intPart);
  const normalizedFrac = fracRaw.length > 0 ? `.${fracRaw.padEnd(2, '0')}` : '.00';
  const normalized = `${signedMicros < 0 ? '-' : ''}${normalizedInt}${normalizedFrac}`;

  return {
    valid: true,
    normalized,
    scaledMicros: signedMicros,
    isNegative: signedMicros < 0,
  };
}

/**
 * Estimates the new rent in integer cents from `currentRentCents` and `rateMicros`
 * (`1.00% = 10000` micros, i.e., factor denominator = `1_000_000`) using pure
 * BigInt integer arithmetic with half-up rounding so floating-point drift is impossible.
 */
export function estimateRentFromRateMicros(currentRentCents: number, rateMicros: number): number {
  const rent = BigInt(Math.max(0, Math.trunc(currentRentCents)));
  const factor = 1_000_000n + BigInt(Math.trunc(rateMicros));
  if (factor <= 0n) {
    return 0;
  }
  const numerator = rent * factor + 500_000n;
  return Number(numerator / 1_000_000n);
}
