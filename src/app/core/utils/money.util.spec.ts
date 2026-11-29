import { formatCentsToBrl, parseBrlInputToCents } from './money.util';

describe('money.util', () => {
  describe('parseBrlInputToCents', () => {
    it('parses formatted BRL strings into integer cents without floating-point math', () => {
      expect(parseBrlInputToCents('R$ 1.250,50')).toBe(125050);
      expect(parseBrlInputToCents('850,00')).toBe(85000);
      expect(parseBrlInputToCents('R$ 0,05')).toBe(5);
      expect(parseBrlInputToCents('R$ 1.000.000,99')).toBe(100000099);
    });

    it('preserves negative sign and handles empty or zero inputs cleanly', () => {
      expect(parseBrlInputToCents('-R$ 50,00')).toBe(-5000);
      expect(parseBrlInputToCents('-125,90')).toBe(-12590);
      expect(parseBrlInputToCents('0,00')).toBe(0);
      expect(parseBrlInputToCents('')).toBe(0);
      expect(parseBrlInputToCents(null)).toBe(0);
      expect(parseBrlInputToCents(undefined)).toBe(0);
    });
  });

  describe('formatCentsToBrl', () => {
    it('formats positive, zero, and negative integer cents accurately', () => {
      expect(formatCentsToBrl(125050)).toBe('R$ 1.250,50');
      expect(formatCentsToBrl(85000)).toBe('R$ 850,00');
      expect(formatCentsToBrl(5)).toBe('R$ 0,05');
      expect(formatCentsToBrl(0)).toBe('R$ 0,00');
      expect(formatCentsToBrl(-5000)).toBe('-R$ 50,00');
      expect(formatCentsToBrl(-123456789)).toBe('-R$ 1.234.567,89');
    });

    it('avoids floating-point drift on large values and handles non-finite inputs', () => {
      expect(formatCentsToBrl(199999999)).toBe('R$ 1.999.999,99');
      expect(formatCentsToBrl(Number.NaN)).toBe('R$ 0,00');
      expect(formatCentsToBrl(null)).toBe('R$ 0,00');
      expect(formatCentsToBrl(undefined)).toBe('R$ 0,00');
    });
  });
});
