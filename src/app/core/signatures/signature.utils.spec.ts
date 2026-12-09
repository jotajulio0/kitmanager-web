import { DestroyRef } from '@angular/core';
import {
  ManagedBlobUrl,
  computeBlobSha256Hex,
  downloadSignaturePdfBlob,
  formatSignatureCpf,
  formatSignaturePhoneBr,
  isValidSignatureCpf,
  sanitizeOtpCode,
  signatureDocumentTypeLabel,
  signatureEnvelopeStatusBadge,
  signatureEventTypeLabel,
  signatureSignedViaLabel,
  signatureSignerRoleLabel,
  signatureSignerStatusBadge,
  signatureTsaStatusBadge,
} from './signature.utils';

describe('signature.utils', () => {
  describe('pt-BR label and badge mappers', () => {
    it('maps document types, signer roles, signed_via, and event types to pt-BR', () => {
      expect(signatureDocumentTypeLabel('LEASE_CONTRACT')).toBe('Contrato de Locação');
      expect(signatureDocumentTypeLabel('READJUSTMENT_AMENDMENT')).toBe('Aditivo de Reajuste');
      expect(signatureDocumentTypeLabel('INSPECTION_REPORT')).toBe('Laudo de Vistoria');

      expect(signatureSignerRoleLabel('LANDLORD')).toBe('Locador');
      expect(signatureSignerRoleLabel('TENANT')).toBe('Inquilino');
      expect(signatureSignerRoleLabel('GUARANTOR')).toBe('Fiador');
      expect(signatureSignerRoleLabel('WITNESS')).toBe('Testemunha');

      expect(signatureSignedViaLabel('STAFF')).toBe('Painel Administrativo');
      expect(signatureSignedViaLabel('PORTAL')).toBe('Portal do Inquilino');
      expect(signatureSignedViaLabel('PUBLIC_LINK')).toBe('Link Público');

      expect(signatureEventTypeLabel('ENVELOPE_CREATED')).toBe('Envelope criado');
      expect(signatureEventTypeLabel('OTP_SENT')).toBe('Código enviado via WhatsApp');
      expect(signatureEventTypeLabel('ENVELOPE_COMPLETED')).toBe('Envelope concluído');
      expect(signatureEventTypeLabel('FUTURE_BACKEND_EVENT')).toBe('Evento de assinatura');
      expect(signatureEventTypeLabel('toString')).toBe('Evento de assinatura');
    });

    it('maps envelope status, signer status, and TSA status badges', () => {
      expect(signatureEnvelopeStatusBadge('PENDING')).toEqual({
        label: 'Aguardando assinaturas',
        tone: 'warning',
      });
      expect(signatureEnvelopeStatusBadge('SEALING')).toEqual({
        label: 'Selando documento',
        tone: 'info',
      });
      expect(signatureEnvelopeStatusBadge('COMPLETED')).toEqual({
        label: 'Concluído',
        tone: 'success',
      });
      expect(signatureEnvelopeStatusBadge('CANCELED').tone).toBe('neutral');
      expect(signatureEnvelopeStatusBadge('EXPIRED').tone).toBe('danger');

      expect(signatureSignerStatusBadge('SIGNED')).toEqual({
        label: 'Assinado',
        tone: 'success',
      });
      expect(signatureTsaStatusBadge('STAMPED')).toEqual({
        label: 'Carimbo de tempo aplicado',
        tone: 'success',
      });
      expect(signatureTsaStatusBadge('FAILED').tone).toBe('danger');
    });
  });

  describe('CPF, phone, and OTP utilities (strict ASCII digits)', () => {
    it('validates Brazilian CPFs using mod-11 with strictly ASCII digits', () => {
      expect(isValidSignatureCpf('52998224725')).toBe(true);
      expect(isValidSignatureCpf('529.982.247-25')).toBe(true);
      expect(isValidSignatureCpf('11144477735')).toBe(true);

      expect(isValidSignatureCpf('11111111111')).toBe(false);
      expect(isValidSignatureCpf('000.000.000-00')).toBe(false);
      expect(isValidSignatureCpf('52998224726')).toBe(false);
      expect(isValidSignatureCpf('5299822472')).toBe(false);
      expect(isValidSignatureCpf('52998224725abc')).toBe(false);
      // Arabic-Indic numerals must be strictly rejected
      expect(isValidSignatureCpf('٥٢٩٩٨٢٢٤٧٢٥')).toBe(false);
    });

    it('formats CPF, phone numbers, and 6-digit OTPs stripping non-ASCII characters', () => {
      expect(formatSignatureCpf('52998224725')).toBe('529.982.247-25');
      expect(formatSignatureCpf('529982')).toBe('529.982');
      expect(formatSignatureCpf('529abc98224725999')).toBe('529.982.247-25');

      expect(formatSignaturePhoneBr('11987654321')).toBe('(11) 98765-4321');
      expect(formatSignaturePhoneBr('+551132345678')).toBe('(11) 3234-5678');

      expect(sanitizeOtpCode('12a3-456789')).toBe('123456');
      expect(sanitizeOtpCode('١٢٣٤٥٦')).toBe('');
    });
  });

  describe('Web Crypto SHA-256 calculator', () => {
    it('computes exact lowercase 64-char SHA-256 hex for empty and text blobs', async () => {
      const emptyHex = await computeBlobSha256Hex(new Blob([]));
      expect(emptyHex).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');

      const helloHex = await computeBlobSha256Hex(
        new Blob(['hello world'], { type: 'text/plain' }),
      );
      expect(helloHex).toBe('b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9');
      expect(helloHex).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  describe('Safe PDF Blob URL lifecycle', () => {
    it('creates and revokes Object URL on downloadSignaturePdfBlob', () => {
      vi.useFakeTimers();
      const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf-1');
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);

      try {
        downloadSignaturePdfBlob(new Blob(['%PDF-1.7'], { type: 'application/pdf' }), 'contrato');
        expect(createSpy).toHaveBeenCalledTimes(1);
        expect(clickSpy).toHaveBeenCalledTimes(1);

        vi.runAllTimers();
        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-pdf-1');
      } finally {
        createSpy.mockRestore();
        revokeSpy.mockRestore();
        clickSpy.mockRestore();
        vi.useRealTimers();
      }
    });

    it('ManagedBlobUrl revokes previous URL on replace and current URL on DestroyRef', () => {
      const destroyCallbacks: Array<() => void> = [];
      const fakeDestroyRef = {
        onDestroy: (cb: () => void) => {
          destroyCallbacks.push(cb);
          return () => undefined;
        },
      } as unknown as DestroyRef;

      let seq = 0;
      const createSpy = vi
        .spyOn(URL, 'createObjectURL')
        .mockImplementation(() => `blob:managed-${++seq}`);
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

      try {
        const manager = new ManagedBlobUrl(fakeDestroyRef);
        const first = manager.replace(new Blob(['pdf1']));
        expect(first).toBe('blob:managed-1');

        const second = manager.replace(new Blob(['pdf2']));
        expect(second).toBe('blob:managed-2');
        expect(revokeSpy).toHaveBeenCalledWith('blob:managed-1');

        destroyCallbacks.forEach((cb) => cb());
        expect(revokeSpy).toHaveBeenCalledWith('blob:managed-2');
        expect(manager.url).toBeNull();
      } finally {
        createSpy.mockRestore();
        revokeSpy.mockRestore();
      }
    });
  });
});
