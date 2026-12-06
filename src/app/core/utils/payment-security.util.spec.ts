import {
  buildSafePixQrDataUrl,
  isTrustedMercadoPagoAuthorizeUrl,
  sanitizeExternalHttpsUrl,
  sanitizeReturnUrl,
} from './payment-security.util';

describe('payment-security.util', () => {
  describe('isTrustedMercadoPagoAuthorizeUrl', () => {
    it('accepts official HTTPS Mercado Pago OAuth hosts', () => {
      expect(
        isTrustedMercadoPagoAuthorizeUrl(
          'https://auth.mercadopago.com.br/authorization?client_id=123&response_type=code',
        ),
      ).toBe(true);
      expect(
        isTrustedMercadoPagoAuthorizeUrl(
          'https://auth.mercadopago.com/authorization?client_id=123&state=abc',
        ),
      ).toBe(true);
    });

    it('blocks non-HTTPS, lookalike open-redirect hosts, javascript:, credentials, and custom ports', () => {
      expect(isTrustedMercadoPagoAuthorizeUrl('http://auth.mercadopago.com.br/authorization')).toBe(
        false,
      );
      expect(
        isTrustedMercadoPagoAuthorizeUrl('https://auth.mercadopago.com.br.evil.com/authorization'),
      ).toBe(false);
      expect(isTrustedMercadoPagoAuthorizeUrl('https://evilmercadopago.com/authorization')).toBe(
        false,
      );
      expect(
        isTrustedMercadoPagoAuthorizeUrl('https://evil.com/?next=auth.mercadopago.com.br'),
      ).toBe(false);
      expect(isTrustedMercadoPagoAuthorizeUrl('javascript:alert(1)')).toBe(false);
      expect(
        isTrustedMercadoPagoAuthorizeUrl('https://user:pass@auth.mercadopago.com.br/authorization'),
      ).toBe(false);
      expect(
        isTrustedMercadoPagoAuthorizeUrl('https://auth.mercadopago.com.br:8443/authorization'),
      ).toBe(false);
      expect(isTrustedMercadoPagoAuthorizeUrl('')).toBe(false);
      expect(isTrustedMercadoPagoAuthorizeUrl(null)).toBe(false);
    });
  });

  describe('sanitizeExternalHttpsUrl', () => {
    it('allows strictly HTTPS external URLs and rejects http:, javascript:, data:, and credentials', () => {
      expect(sanitizeExternalHttpsUrl('https://www.mercadopago.com.br/payments/123/ticket')).toBe(
        'https://www.mercadopago.com.br/payments/123/ticket',
      );
      expect(sanitizeExternalHttpsUrl('https://sandbox.asaas.com/b/pdf/pay_123')).toBe(
        'https://sandbox.asaas.com/b/pdf/pay_123',
      );
      expect(sanitizeExternalHttpsUrl('http://sandbox.asaas.com/b/pdf/pay_123')).toBeNull();
      expect(sanitizeExternalHttpsUrl('javascript:alert(1)')).toBeNull();
      expect(sanitizeExternalHttpsUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
      expect(sanitizeExternalHttpsUrl('https://user:pass@sandbox.asaas.com/pay')).toBeNull();
      expect(sanitizeExternalHttpsUrl('not-a-url')).toBeNull();
      expect(sanitizeExternalHttpsUrl(undefined)).toBeNull();
    });
  });

  describe('buildSafePixQrDataUrl', () => {
    it('accepts valid base64 PNG payloads and rejects SVG, HTML, and invalid base64', () => {
      expect(buildSafePixQrDataUrl('iVBORw0KGgoAAAANSUhEUg==')).toBe(
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
      );
      expect(buildSafePixQrDataUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==')).toBe(
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
      );
      expect(buildSafePixQrDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBeNull();
      expect(buildSafePixQrDataUrl('javascript:alert(1)')).toBeNull();
      expect(buildSafePixQrDataUrl('not valid base64!!!')).toBeNull();
      expect(buildSafePixQrDataUrl('short')).toBeNull();
      expect(buildSafePixQrDataUrl('')).toBeNull();
    });
  });

  describe('sanitizeReturnUrl', () => {
    it('strips OAuth callback query params and maps callback paths back to /settings/payments', () => {
      expect(
        sanitizeReturnUrl('/settings/payment-gateway/mercadopago/callback?code=TG-123&state=xyz'),
      ).toBe('/settings/payments');
      expect(sanitizeReturnUrl('/settings/payments?code=abc&state=def&tab=1')).toBe(
        '/settings/payments?tab=1',
      );
      expect(sanitizeReturnUrl('/billing/invoices?invoiceId=inv-1')).toBe(
        '/billing/invoices?invoiceId=inv-1',
      );
      expect(sanitizeReturnUrl('//evil.com/phish')).toBeUndefined();
      expect(sanitizeReturnUrl('/')).toBeUndefined();
    });
  });
});
