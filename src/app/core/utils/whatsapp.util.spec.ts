import {
  buildWhatsAppChargeMessage,
  buildWhatsAppChargeUrl,
  normalizeBrazilianPhone,
} from './whatsapp.util';

describe('whatsapp.util', () => {
  it('normalizes Brazilian phone numbers with country code 55 without duplicating it', () => {
    expect(normalizeBrazilianPhone('(11) 98765-4321')).toBe('5511987654321');
    expect(normalizeBrazilianPhone('5511987654321')).toBe('5511987654321');
    expect(normalizeBrazilianPhone('+55 (21) 3344-5566')).toBe('552133445566');
    expect(normalizeBrazilianPhone('')).toBe('');
  });

  it('formats Portuguese charge message including reference month, BRL amount, due date, Asaas link, and Pix Copia e Cola', () => {
    const message = buildWhatsAppChargeMessage({
      tenantName: 'Carlos Souza',
      unitIdentifier: 'Kitnet 07',
      referenceMonth: '11/2026',
      amountCents: 135075,
      dueDate: '10/12/2026',
      invoiceUrl: 'https://www.asaas.com/i/xyz123',
      pixCopyPaste: '00020126580014br.gov.bcb.pix0136key',
    });

    expect(message).toContain('Olá, Carlos Souza!');
    expect(message).toContain('11/2026 (Kitnet 07)');
    expect(message).toContain('Valor: R$ 1.350,75');
    expect(message).toContain('Vencimento: 10/12/2026');
    expect(message).toContain('Link da fatura: https://www.asaas.com/i/xyz123');
    expect(message).toContain('Pix Copia e Cola:\n00020126580014br.gov.bcb.pix0136key');
  });

  it('generates encoded wa.me URL for both structured details and plain text messages', () => {
    const rawUrl = buildWhatsAppChargeUrl('(31) 99988-7766', 'Olá! Sua fatura vence amanhã.');
    expect(rawUrl).toBe(
      `https://wa.me/5531999887766?text=${encodeURIComponent('Olá! Sua fatura vence amanhã.')}`
    );

    const structuredUrl = buildWhatsAppChargeUrl('5511991234567', {
      referenceMonth: '12/2026',
      amountCents: 98000,
      dueDate: '05/12/2026',
    });
    expect(structuredUrl.startsWith('https://wa.me/5511991234567?text=')).toBe(true);
    expect(decodeURIComponent(structuredUrl.split('?text=')[1])).toContain('R$ 980,00');
  });
});
