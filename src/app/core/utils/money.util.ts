/**
 * Zero-float Brazilian Real (BRL) currency utilities.
 *
 * All monetary amounts in KitnetManager are represented strictly as integer cents
 * (`int64` on the backend). Never perform IEEE-754 floating-point arithmetic on money.
 */

/**
 * Strips non-digit characters (preserving an optional leading minus sign) and
 * parses integer cents cleanly.
 *
 * Examples:
 * - "R$ 1.250,50" -> 125050
 * - "850,00"      -> 85000
 * - "-R$ 50,00"   -> -5000
 * - ""            -> 0
 */
export function parseBrlInputToCents(input: string | null | undefined): number {
  if (!input) {
    return 0;
  }

  const trimmed = input.trim();
  const isNegative = trimmed.startsWith('-');
  const digits = trimmed.replace(/\D/g, '');

  if (!digits) {
    return 0;
  }

  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed === 0) {
    return 0;
  }

  return isNegative ? -parsed : parsed;
}

/**
 * Formats integer cents into a `pt-BR` BRL currency string using pure integer
 * division and modulo arithmetic so floating-point precision drift is impossible.
 *
 * Examples:
 * - 125050 -> "R$ 1.250,50"
 * - -5000  -> "-R$ 50,00"
 * - 0      -> "R$ 0,00"
 */
export function formatCentsToBrl(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) {
    return 'R$ 0,00';
  }

  const integerCents = Math.trunc(cents);
  const isNegative = integerCents < 0;
  const absCents = Math.abs(integerCents);

  const wholeUnits = Math.trunc(absCents / 100);
  const remainderCents = absCents % 100;

  const groupedWhole = String(wholeUnits).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const paddedCents = String(remainderCents).padStart(2, '0');

  return `${isNegative ? '-' : ''}R$ ${groupedWhole},${paddedCents}`;
}

const MAX_BRL_INPUT_DIGITS = 13;

/**
 * Formats raw user input into a `pt-BR` BRL currency string in real time
 * (ATM/cents-first style: "1" -> "R$ 0,01", "1000" -> "R$ 10,00", "100000" -> "R$ 1.000,00").
 */
export function formatBrlInputRealtime(input: string | null | undefined): string {
  if (!input) {
    return formatCentsToBrl(0);
  }

  const normalizedDigits = input.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_BRL_INPUT_DIGITS);
  const cents = Math.max(0, parseBrlInputToCents(normalizedDigits));
  return formatCentsToBrl(cents);
}
