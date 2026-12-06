import {
  countInclusiveMonths,
  estimateRentFromRateMicros,
  formatMonthNamePtBr,
  formatPercentPtBr,
  formatYearMonthPtBr,
  normalizeCustomRatePercent,
  validateReportMonthRange,
} from './period.util';

describe('period.util', () => {
  it('validates report month ranges enforcing <= 24 months and years 2000..2100', () => {
    expect(countInclusiveMonths('2025-01', '2026-12')).toBe(24);
    expect(validateReportMonthRange('2025-01', '2026-12', 24)).toBeNull();

    expect(countInclusiveMonths('2025-01', '2027-01')).toBe(25);
    expect(validateReportMonthRange('2025-01', '2027-01', 24)).toBe(
      'O período selecionado não pode ultrapassar 24 meses.',
    );

    expect(validateReportMonthRange('2026-06', '2026-05', 24)).toContain('anterior ou igual');
    expect(validateReportMonthRange('1999-01', '1999-12', 24)).toContain('2000 e 2100');
  });

  it('normalizes comma and dot percentage strings to dot-decimal without float drift', () => {
    expect(normalizeCustomRatePercent('4,50')).toEqual({
      valid: true,
      normalized: '4.50',
      scaledMicros: 45_000,
      isNegative: false,
    });

    expect(normalizeCustomRatePercent('-2,25%')).toEqual({
      valid: true,
      normalized: '-2.25',
      scaledMicros: -22_500,
      isNegative: true,
    });

    expect(normalizeCustomRatePercent('0')).toEqual({
      valid: true,
      normalized: '0.00',
      scaledMicros: 0,
      isNegative: false,
    });

    expect(normalizeCustomRatePercent('-50,01').valid).toBe(false);
    expect(normalizeCustomRatePercent('200,01').valid).toBe(false);
    expect(normalizeCustomRatePercent('abc').valid).toBe(false);
  });

  it('computes estimated rent from micro-percent strictly in integer cents', () => {
    // R$ 1.200,00 (120000 cents) + 4.50% (45000 micros) = R$ 1.254,00 (125400 cents)
    expect(estimateRentFromRateMicros(120_000, 45_000)).toBe(125_400);
    // R$ 1.000,00 (100000 cents) - 2.50% (-25000 micros) = R$ 975,00 (97500 cents)
    expect(estimateRentFromRateMicros(100_000, -25_000)).toBe(97_500);
  });

  it('formats YYYY-MM and percentages in pt-BR', () => {
    expect(formatYearMonthPtBr('2026-01')).toBe('Jan/2026');
    expect(formatYearMonthPtBr('2026-12-01')).toBe('Dez/2026');
    expect(formatMonthNamePtBr(3)).toBe('Março');
    expect(formatPercentPtBr(8.45)).toBe('8,45%');
    expect(formatPercentPtBr(null)).toBe('—');
  });
});
