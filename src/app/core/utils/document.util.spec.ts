import { FormControl } from '@angular/forms';
import {
  brazilianPhoneValidator,
  cnpjValidator,
  cpfOrCnpjValidator,
  cpfValidator,
  digitsOnly,
  formatCpfCnpj,
  formatPhoneBr,
  isValidBrazilianPhone,
  isValidCnpj,
  isValidCpf,
} from './document.util';
import { buildWhatsAppChargeUrl } from './whatsapp.util';

describe('document.util & whatsapp.util', () => {
  describe('CPF validation', () => {
    it('accepts valid CPFs (masked and unmasked)', () => {
      expect(isValidCpf('52998224725')).toBe(true);
      expect(isValidCpf('529.982.247-25')).toBe(true);
    });

    it('rejects repeated digits, invalid check digits, and wrong lengths', () => {
      expect(isValidCpf('11111111111')).toBe(false);
      expect(isValidCpf('000.000.000-00')).toBe(false);
      expect(isValidCpf('52998224726')).toBe(false);
      expect(isValidCpf('12345')).toBe(false);
    });

    it('validates Reactive Forms controls via cpfValidator', () => {
      expect(cpfValidator(new FormControl(''))).toBeNull();
      expect(cpfValidator(new FormControl('529.982.247-25'))).toBeNull();
      expect(cpfValidator(new FormControl('111.111.111-11'))).toEqual({ invalidCpf: true });
    });
  });

  describe('CNPJ validation', () => {
    it('accepts valid CNPJs (masked and unmasked)', () => {
      expect(isValidCnpj('11222333000181')).toBe(true);
      expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    });

    it('rejects repeated digits, invalid check digits, and wrong lengths', () => {
      expect(isValidCnpj('00000000000000')).toBe(false);
      expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
      expect(isValidCnpj('11222333')).toBe(false);
    });

    it('validates Reactive Forms controls via cnpjValidator and cpfOrCnpjValidator', () => {
      expect(cnpjValidator(new FormControl('11.222.333/0001-81'))).toBeNull();
      expect(cnpjValidator(new FormControl('11.111.111/1111-11'))).toEqual({ invalidCnpj: true });

      expect(cpfOrCnpjValidator(new FormControl('52998224725'))).toBeNull();
      expect(cpfOrCnpjValidator(new FormControl('11222333000181'))).toBeNull();
      expect(cpfOrCnpjValidator(new FormControl('12345678901'))).toEqual({
        invalidCpfCnpj: true,
      });
    });
  });

  describe('formatting helpers', () => {
    it('formats CPF, CNPJ, phone numbers, and strips non-digits', () => {
      expect(digitsOnly('(11) 98765-4321')).toBe('11987654321');
      expect(formatCpfCnpj('52998224725')).toBe('529.982.247-25');
      expect(formatCpfCnpj('11222333000181')).toBe('11.222.333/0001-81');
      expect(formatPhoneBr('11987654321')).toBe('(11) 98765-4321');
      expect(formatPhoneBr('551132345678')).toBe('(11) 3234-5678');
    });

    it('validates Brazilian phone numbers (10/11 local digits or E.164 55 prefix)', () => {
      expect(isValidBrazilianPhone('(11) 98765-4321')).toBe(true);
      expect(isValidBrazilianPhone('+55 (11) 98765-4321')).toBe(true);
      expect(isValidBrazilianPhone('551132345678')).toBe(true);
      expect(isValidBrazilianPhone('00987654321')).toBe(false);
      expect(isValidBrazilianPhone('11887654321')).toBe(false);
      expect(isValidBrazilianPhone('11111111111')).toBe(false);
      expect(isValidBrazilianPhone('12345')).toBe(false);

      expect(brazilianPhoneValidator(new FormControl(''))).toBeNull();
      expect(brazilianPhoneValidator(new FormControl('(11) 98765-4321'))).toBeNull();
      expect(brazilianPhoneValidator(new FormControl('12345'))).toEqual({
        invalidBrazilianPhone: true,
      });
    });

    it('builds normalized Brazilian WhatsApp charge URLs', () => {
      const url = buildWhatsAppChargeUrl('(11) 98765-4321', {
        tenantName: 'Maria',
        unitIdentifier: 'Kitnet 04',
        referenceMonth: '11/2026',
        amountCents: 125050,
        dueDate: '05/12/2026',
        invoiceUrl: 'https://www.asaas.com/i/abc',
        pixCopyPaste: '00020126580014br.gov.bcb.pix',
      });

      expect(url.startsWith('https://wa.me/5511987654321?text=')).toBe(true);
      const decoded = decodeURIComponent(url.split('?text=')[1]);
      expect(decoded).toContain('R$ 1.250,50');
      expect(decoded).toContain('05/12/2026');
      expect(decoded).toContain('https://www.asaas.com/i/abc');
      expect(decoded).toContain('00020126580014br.gov.bcb.pix');
    });
  });
});
