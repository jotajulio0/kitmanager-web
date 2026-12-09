import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import {
  mapSignatureError,
  mapSignatureErrorAsync,
  parseRetryAfterSeconds,
} from './signature-error.util';

describe('signature-error.util', () => {
  it('extracts Retry-After seconds from numeric header and HTTP-date header', () => {
    const numericErr = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '45' }),
      error: { title: 'Too Many Requests', status: 429, detail: 'Cooldown active' },
    });
    expect(parseRetryAfterSeconds(numericErr)).toBe(45);

    const nowMs = Date.parse('2026-12-09T01:00:00Z');
    const dateErr = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': 'Wed, 09 Dec 2026 01:00:30 GMT' }),
      error: { title: 'Too Many Requests', status: 429 },
    });
    expect(parseRetryAfterSeconds(dateErr, nowMs)).toBe(30);
  });

  it('maps 429 cooldown and max OTP attempts into clear pt-BR messages with retryAfterSeconds', () => {
    const cooldownErr = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '42' }),
      error: {
        title: 'Too Many Requests',
        status: 429,
        detail: 'Please wait before resending OTP',
      },
    });
    const mappedCooldown = mapSignatureError(cooldownErr);
    expect(mappedCooldown.kind).toBe('rate_limited');
    expect(mappedCooldown.retryAfterSeconds).toBe(42);
    expect(mappedCooldown.detail).toContain('42 segundos');

    const maxAttemptsErr = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '60' }),
      error: {
        title: 'Too Many Requests',
        status: 429,
        detail: 'Maximum OTP verification attempts exceeded',
      },
    });
    const mappedAttempts = mapSignatureError(maxAttemptsErr);
    expect(mappedAttempts.kind).toBe('rate_limited');
    expect(mappedAttempts.title).toBe('Limite de tentativas atingido');
    expect(mappedAttempts.detail).toContain('60 segundos');
  });

  it('maps 422 wrong CPF, wrong OTP, expired OTP, and missing consent terms to pt-BR', () => {
    const wrongCpf = mapSignatureError(
      new HttpErrorResponse({
        status: 422,
        error: { status: 422, detail: 'CPF does not match registered signer' },
      }),
    );
    expect(wrongCpf.kind).toBe('validation');
    expect(wrongCpf.title).toBe('CPF não confere');

    const wrongOtp = mapSignatureError(
      new HttpErrorResponse({
        status: 422,
        error: { status: 422, detail: 'Invalid verification code' },
      }),
    );
    expect(wrongOtp.title).toBe('Código inválido');

    const expiredOtp = mapSignatureError(
      new HttpErrorResponse({
        status: 422,
        error: { status: 422, detail: 'OTP code expired' },
      }),
    );
    expect(expiredOtp.title).toBe('Código expirado');

    const termsErr = mapSignatureError(
      new HttpErrorResponse({
        status: 422,
        error: { status: 422, detail: 'accepted_terms must be true' },
      }),
    );
    expect(termsErr.title).toBe('Aceite obrigatório');
  });

  it('maps 410 Gone, 409 Conflict, 404 Not Found, 400 Bad Request, and 503 WhatsApp unavailable', () => {
    const expiredLink = mapSignatureError(
      new HttpErrorResponse({
        status: 410,
        error: { status: 410, detail: 'Public signature link expired' },
      }),
    );
    expect(expiredLink.kind).toBe('gone');
    expect(expiredLink.title).toBe('Link expirado');

    const canceledLink = mapSignatureError(
      new HttpErrorResponse({
        status: 410,
        error: { status: 410, detail: 'Signer link revoked after regeneration' },
      }),
    );
    expect(canceledLink.kind).toBe('gone');
    expect(canceledLink.title).toBe('Link indisponível');

    const alreadySigned = mapSignatureError(
      new HttpErrorResponse({
        status: 409,
        error: { status: 409, detail: 'Signer has already signed this envelope' },
      }),
    );
    expect(alreadySigned.kind).toBe('conflict');
    expect(alreadySigned.title).toBe('Documento já assinado');

    const notFound = mapSignatureError(
      new HttpErrorResponse({
        status: 404,
        error: { status: 404, detail: 'Envelope not found' },
      }),
    );
    expect(notFound.kind).toBe('not_found');

    const badReq = mapSignatureError(
      new HttpErrorResponse({
        status: 400,
        error: { status: 400, detail: 'json: unknown field "foo"' },
      }),
    );
    expect(badReq.kind).toBe('bad_request');
    expect(badReq.detail).not.toContain('unknown field');

    const waDown = mapSignatureError(
      new HttpErrorResponse({
        status: 503,
        error: { status: 503, detail: 'WhatsApp provider unavailable: stack trace details' },
      }),
    );
    expect(waDown.kind).toBe('service_unavailable');
    expect(waDown.title).toBe('Envio via WhatsApp indisponível');
    expect(waDown.detail).not.toContain('stack trace');

    const payloadTooLarge = mapSignatureError(
      new HttpErrorResponse({
        status: 413,
        error: { status: 413, title: 'Payload Too Large', detail: 'Request body exceeds limit' },
      }),
    );
    expect(payloadTooLarge.kind).toBe('payload_too_large');
    expect(payloadTooLarge.title).toBe('Requisição muito grande');
  });

  it('unwraps RFC 7807 JSON Blob error responses in mapSignatureErrorAsync', async () => {
    const jsonBlob = new Blob(
      [JSON.stringify({ status: 410, title: 'Gone', detail: 'Envelope expired' })],
      { type: 'application/problem+json' },
    );
    const blobError = new HttpErrorResponse({
      status: 410,
      error: jsonBlob,
    });

    const mapped = await mapSignatureErrorAsync(blobError);
    expect(mapped.kind).toBe('gone');
    expect(mapped.title).toBe('Link expirado');
  });
});
