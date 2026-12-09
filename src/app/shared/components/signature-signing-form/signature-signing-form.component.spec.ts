import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { RequestOTPResponse, SignDocumentRequest } from '../../../core/signatures/signature.models';
import { SignatureSigningFormComponent } from './signature-signing-form.component';

describe('SignatureSigningFormComponent', () => {
  const CONSENT_TEXT =
    'Declaro que li integralmente o contrato e concordo com a assinatura eletrônica avançada (Lei 14.063/2020).';
  const MASKED_PHONE = '+55 ** *****-1234';

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SignatureSigningFormComponent],
    }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setNativeInput(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function createFixture() {
    const fixture = TestBed.createComponent(SignatureSigningFormComponent);
    fixture.componentRef.setInput('consentText', CONSENT_TEXT);
    fixture.componentRef.setInput('maskedPhone', MASKED_PHONE);
    fixture.componentRef.setInput('maskedCpf', '***.982.247-**');
    fixture.detectChanges();
    return fixture;
  }

  it('renders WhatsApp-only copy, masked phone, masked CPF hint, and verbatim consent text', () => {
    const fixture = createFixture();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Enviar código via WhatsApp');
    expect(text).toContain(MASKED_PHONE);
    expect(text).toContain('***.982.247-**');
    expect(text).toContain(CONSENT_TEXT);
    expect(text).toContain(
      'Li e concordo integralmente com o documento e com os termos da assinatura eletrônica avançada',
    );
    expect(text.toLowerCase()).not.toContain('e-mail');

    const otpInput = fixture.nativeElement.querySelector('#km-sig-otp-input') as HTMLInputElement;
    expect(otpInput.getAttribute('maxlength')).toBe('6');
    expect(otpInput.getAttribute('autocomplete')).toBe('one-time-code');
    expect(otpInput.getAttribute('inputmode')).toBe('numeric');
  });

  it('starts a live 60-second cooldown timer from resend_available_at, re-enables at 0, and cleans up on destroy', () => {
    vi.useFakeTimers();
    const now = Date.parse('2026-12-09T10:00:00Z');
    vi.setSystemTime(now);

    const requestSpy = vi.fn((): Observable<RequestOTPResponse> => {
      const current = Date.now();
      return of({
        channel: 'WHATSAPP',
        destination_masked: MASKED_PHONE,
        expires_at: new Date(current + 10 * 60 * 1000).toISOString(),
        resend_available_at: new Date(current + 60 * 1000).toISOString(),
      });
    });
    const fixture = createFixture();
    fixture.componentRef.setInput('requestOtpFn', requestSpy);
    fixture.detectChanges();

    const otpButton = fixture.nativeElement.querySelector(
      '.km-sig-step__otp-action button',
    ) as HTMLButtonElement;
    expect(otpButton.disabled).toBe(false);

    otpButton.click();
    fixture.detectChanges();

    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(otpButton.disabled).toBe(true);
    expect(otpButton.textContent).toContain('Reenviar em 60s');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('válido por 10 minutos');

    vi.advanceTimersByTime(15_000);
    fixture.detectChanges();
    expect(otpButton.textContent).toContain('Reenviar em 45s');
    expect(otpButton.disabled).toBe(true);

    vi.advanceTimersByTime(45_000);
    fixture.detectChanges();
    expect(otpButton.disabled).toBe(false);
    expect(otpButton.textContent).toContain('Reenviar código via WhatsApp');

    // Start cooldown again and verify destroy clears interval cleanly
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');
    otpButton.click();
    fixture.detectChanges();
    expect(otpButton.disabled).toBe(true);

    fixture.destroy();
    expect(clearIntervalSpy).toHaveBeenCalled();
    clearIntervalSpy.mockRestore();
  });

  it('gates submission until 6-digit ASCII OTP + valid mod-11 CPF + consent checkbox are all valid', () => {
    const fixture = createFixture();
    const emitted: SignDocumentRequest[] = [];
    fixture.componentInstance.submitSign.subscribe((payload) => emitted.push(payload));

    const otpInput = fixture.nativeElement.querySelector('#km-sig-otp-input') as HTMLInputElement;
    const cpfInput = fixture.nativeElement.querySelector('#km-sig-cpf-input') as HTMLInputElement;
    const submitBtn = fixture.nativeElement.querySelector(
      '.km-sig-actions button[type="submit"]',
    ) as HTMLButtonElement;

    expect(submitBtn.disabled).toBe(true);

    // Non-ASCII digits and letters are stripped from OTP
    setNativeInput(otpInput, '12a34٥5678');
    fixture.detectChanges();
    expect(otpInput.value).toBe('123456');
    expect(submitBtn.disabled).toBe(true);

    // Invalid CPF shows inline error and keeps submit disabled
    setNativeInput(cpfInput, '52998224726');
    cpfInput.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(cpfInput.value).toBe('529.982.247-26');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Informe um CPF válido');
    expect(submitBtn.disabled).toBe(true);

    // Valid CPF formatted automatically, but checkbox not yet checked
    setNativeInput(cpfInput, '52998224725');
    fixture.detectChanges();
    expect(cpfInput.value).toBe('529.982.247-25');
    expect(submitBtn.disabled).toBe(true);

    // Check consent checkbox -> submit becomes enabled
    const checkboxInput = fixture.nativeElement.querySelector(
      '#km-sig-accept-terms',
    ) as HTMLInputElement;
    checkboxInput.click();
    fixture.detectChanges();
    expect(submitBtn.disabled).toBe(false);

    // Submit emits strictly normalized SignDocumentRequest
    submitBtn.click();
    fixture.detectChanges();

    expect(emitted).toEqual([
      {
        otp_code: '123456',
        cpf: '52998224725',
        accepted_terms: true,
      },
    ]);
  });

  it('prevents double submission while signFn request is in flight', () => {
    const pending$ = new Subject<unknown>();
    const signSpy = vi.fn(() => pending$.asObservable());

    const fixture = createFixture();
    fixture.componentRef.setInput('signFn', signSpy);
    fixture.detectChanges();

    const otpInput = fixture.nativeElement.querySelector('#km-sig-otp-input') as HTMLInputElement;
    const cpfInput = fixture.nativeElement.querySelector('#km-sig-cpf-input') as HTMLInputElement;
    const checkboxInput = fixture.nativeElement.querySelector(
      '#km-sig-accept-terms',
    ) as HTMLInputElement;
    const submitBtn = fixture.nativeElement.querySelector(
      '.km-sig-actions button[type="submit"]',
    ) as HTMLButtonElement;

    setNativeInput(otpInput, '123456');
    setNativeInput(cpfInput, '52998224725');
    checkboxInput.click();
    fixture.detectChanges();

    submitBtn.click();
    submitBtn.click();
    fixture.detectChanges();

    expect(signSpy).toHaveBeenCalledTimes(1);
    expect(submitBtn.disabled).toBe(true);

    pending$.next({ status: 'COMPLETED' });
    pending$.complete();
    fixture.detectChanges();
    expect(submitBtn.disabled).toBe(false);
  });

  it('displays clear inline pt-BR error banners for 429 cooldown (starting timer) and 503 WhatsApp failure', () => {
    vi.useFakeTimers();
    const cooldownErr = new HttpErrorResponse({
      status: 429,
      headers: new HttpHeaders({ 'Retry-After': '30' }),
      error: { status: 429, detail: 'Please wait before resending OTP' },
    });

    const fixture = createFixture();
    fixture.componentRef.setInput('requestOtpFn', () => throwError(() => cooldownErr));
    fixture.detectChanges();

    const otpButton = fixture.nativeElement.querySelector(
      '.km-sig-step__otp-action button',
    ) as HTMLButtonElement;
    otpButton.click();
    fixture.detectChanges();

    const alertText =
      (fixture.nativeElement.querySelector('.km-sig-notice--danger') as HTMLElement)?.textContent ??
      '';
    expect(alertText).toContain('30 segundos');
    expect(otpButton.disabled).toBe(true);
    expect(otpButton.textContent).toContain('Reenviar em 30s');

    // Advance past cooldown and test 503 delivery unavailable
    vi.advanceTimersByTime(30_000);
    const unavailableErr = new HttpErrorResponse({
      status: 503,
      error: { status: 503, detail: 'WhatsApp delivery provider unavailable' },
    });
    fixture.componentRef.setInput('requestOtpFn', () => throwError(() => unavailableErr));
    fixture.detectChanges();

    otpButton.click();
    fixture.detectChanges();

    const unavailableAlert =
      (fixture.nativeElement.querySelector('.km-sig-notice--danger') as HTMLElement)?.textContent ??
      '';
    expect(unavailableAlert).toContain('Envio via WhatsApp indisponível');
  });

  it('displays clear inline pt-BR errors for 409 already signed, 410 expired, and 422 CPF mismatch on signFn', () => {
    const cases = [
      {
        status: 409,
        detail: 'Signer has already signed this envelope',
        expected: 'Documento já assinado',
      },
      {
        status: 410,
        detail: 'Envelope expired',
        expected: 'Link expirado',
      },
      {
        status: 422,
        detail: 'CPF does not match signer record',
        expected: 'CPF não confere',
      },
    ];

    for (const tc of cases) {
      const fixture = createFixture();
      fixture.componentRef.setInput('signFn', () =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: tc.status,
              error: { status: tc.status, detail: tc.detail },
            }),
        ),
      );
      fixture.detectChanges();

      const otpInput = fixture.nativeElement.querySelector('#km-sig-otp-input') as HTMLInputElement;
      const cpfInput = fixture.nativeElement.querySelector('#km-sig-cpf-input') as HTMLInputElement;
      const checkboxInput = fixture.nativeElement.querySelector(
        '#km-sig-accept-terms',
      ) as HTMLInputElement;
      const submitBtn = fixture.nativeElement.querySelector(
        '.km-sig-actions button[type="submit"]',
      ) as HTMLButtonElement;

      setNativeInput(otpInput, '123456');
      setNativeInput(cpfInput, '52998224725');
      checkboxInput.click();
      fixture.detectChanges();

      submitBtn.click();
      fixture.detectChanges();

      const alertText =
        (fixture.nativeElement.querySelector('.km-sig-notice--danger') as HTMLElement)
          ?.textContent ?? '';
      expect(alertText).toContain(tc.expected);
      fixture.destroy();
    }
  });
});
