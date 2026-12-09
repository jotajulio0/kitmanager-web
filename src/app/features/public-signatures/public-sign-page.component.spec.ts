import { registerLocaleData } from '@angular/common';
import { HttpHeaders, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { authInterceptor } from '../../core/auth/auth.interceptor';
import { AuthStore } from '../../core/auth/auth.store';
import { portalAuthInterceptor } from '../../core/portal-auth/portal-auth.interceptor';
import { PortalAuthStore } from '../../core/portal-auth/portal-auth.store';
import { PublicEnvelopeResponse } from '../../core/signatures/signature.models';
import { PublicSignPageComponent } from './public-sign-page.component';

registerLocaleData(localePt, 'pt-BR');

function makePublicEnvelope(
  overrides: Partial<PublicEnvelopeResponse> = {},
): PublicEnvelopeResponse {
  return {
    envelope_id: 'env-pub-1',
    signature_mode: 'NATIVE_ADVANCED',
    document_type: 'LEASE_CONTRACT',
    title: 'Contrato Kitnet 08',
    organization_name: 'Residencial Flores',
    status: 'PENDING',
    expires_at: '2026-12-23T15:00:00Z',
    original_sha256: 'a'.repeat(64),
    signed_pdf_ready: false,
    consent_version: 'v1',
    consent_text: 'Declaro concordar com a assinatura eletrônica avançada (Lei 14.063/2020).',
    signer_role: 'GUARANTOR',
    signer_name: 'Carlos Souza',
    signer_cpf_masked: '***.982.247-**',
    signer_phone_masked: '+55 ** *****-8888',
    signer_status: 'PENDING',
    otp_channel: 'WHATSAPP',
    otp_ready: true,
    other_signers: [
      {
        role: 'LANDLORD',
        masked_name: 'Ana S***',
        status: 'SIGNED',
        signed_at: '2026-12-08T12:00:00Z',
      },
    ],
    ...overrides,
  };
}

describe('PublicSignPageComponent', () => {
  let httpTesting: HttpTestingController;
  let staffAuthStore: AuthStore;
  let portalAuthStore: PortalAuthStore;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ token: 'secret-raw-token-123' }));

    await TestBed.configureTestingModule({
      imports: [PublicSignPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, portalAuthInterceptor])),
        provideHttpClientTesting(),
        { provide: LOCALE_ID, useValue: 'pt-BR' },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
          },
        },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    staffAuthStore = TestBed.inject(AuthStore);
    portalAuthStore = TestBed.inject(PortalAuthStore);

    // Seed BOTH Staff and Portal sessions to verify strict zero-auth-header isolation
    staffAuthStore.login({ email: 'ana@kitnets.com', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'staff-secret-jwt',
      token_type: 'Bearer',
      expires_at: '2026-12-09T23:00:00Z',
      user: {
        id: 'u1',
        organization_id: 'org-1',
        name: 'Ana',
        email: 'ana@kitnets.com',
        role: 'ADMIN',
      },
    });

    portalAuthStore.login({ email: 'maria@portal.test', password: 'StrongPassword1' }).subscribe();
    httpTesting.expectOne('/api/v1/portal/auth/login').flush({
      access_token: 'portal-secret-jwt',
      token_type: 'Bearer',
      expires_at: '2026-12-09T23:00:00Z',
      must_change_password: false,
      account: {
        id: 'acc-1',
        organization_id: 'org-1',
        tenant_id: 'ten-1',
        tenant_name: 'Maria',
        email: 'maria@portal.test',
        must_change_password: false,
      },
    });
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('fetches once, sends ZERO Authorization headers, and completes WhatsApp OTP -> Sign flow', () => {
    const fixture = TestBed.createComponent(PublicSignPageComponent);
    fixture.detectChanges();

    const getReqs = httpTesting.match('/api/v1/public/signatures/secret-raw-token-123');
    expect(getReqs.length).toBe(1);
    expect(getReqs[0].request.headers.has('Authorization')).toBe(false);
    expect(getReqs[0].request.withCredentials).toBe(false);
    getReqs[0].flush(makePublicEnvelope());

    // Duplicate param emission & repeated detectChanges must NOT trigger extra GETs
    paramMap$.next(convertToParamMap({ token: 'secret-raw-token-123' }));
    fixture.detectChanges();
    fixture.detectChanges();
    expect(httpTesting.match('/api/v1/public/signatures/secret-raw-token-123').length).toBe(0);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Residencial Flores');
    expect(text).toContain('Contrato Kitnet 08');
    expect(text).toContain('Carlos Souza');
    expect(text).toContain('MP nº 2.200-2/2001');
    expect(text).toContain('Lei nº 14.063/2020');
    expect(text).toContain('art. 784, § 4º');

    // Request WhatsApp OTP (no Authorization header)
    const otpBtn = fixture.nativeElement.querySelector(
      '.km-sig-step__otp-action button',
    ) as HTMLButtonElement;
    otpBtn.click();
    const otpReq = httpTesting.expectOne('/api/v1/public/signatures/secret-raw-token-123/otp');
    expect(otpReq.request.method).toBe('POST');
    expect(otpReq.request.headers.has('Authorization')).toBe(false);
    otpReq.flush({
      channel: 'WHATSAPP',
      destination_masked: '+55 ** *****-8888',
      expires_at: '2026-12-09T10:10:00Z',
      resend_available_at: '2026-12-09T10:01:00Z',
    });
    fixture.detectChanges();

    // Fill OTP + CPF + accept legal consent
    const otpInput = fixture.nativeElement.querySelector('#km-sig-otp-input') as HTMLInputElement;
    const cpfInput = fixture.nativeElement.querySelector('#km-sig-cpf-input') as HTMLInputElement;
    const checkbox = fixture.nativeElement.querySelector(
      '#km-sig-accept-terms',
    ) as HTMLInputElement;
    otpInput.value = '112233';
    otpInput.dispatchEvent(new Event('input'));
    cpfInput.value = '52998224725';
    cpfInput.dispatchEvent(new Event('input'));
    checkbox.click();
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      '.km-sig-actions button[type="submit"]',
    ) as HTMLButtonElement;
    submitBtn.click();

    const signReq = httpTesting.expectOne('/api/v1/public/signatures/secret-raw-token-123/sign');
    expect(signReq.request.method).toBe('POST');
    expect(signReq.request.headers.has('Authorization')).toBe(false);
    expect(signReq.request.body).toEqual({
      otp_code: '112233',
      cpf: '52998224725',
      accepted_terms: true,
    });
    signReq.flush(
      makePublicEnvelope({
        signer_status: 'SIGNED',
        signer_signed_at: '2026-12-08T17:00:00Z',
        status: 'COMPLETED',
        completed_at: '2026-12-08T17:00:05Z',
        final_sha256: 'f'.repeat(64),
        signed_pdf_ready: true,
      }),
    );
    fixture.detectChanges();

    // Direct state update without extra GET
    expect(httpTesting.match('/api/v1/public/signatures/secret-raw-token-123').length).toBe(0);
    const completedText = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(completedText).toContain('Baixar PDF Assinado e Selado');
    expect(completedText).toContain('Verificar Autenticidade');
    expect(completedText).toContain('f'.repeat(64));
  });

  it('renders dedicated pt-BR error views for 404, 410 canceled, 410 expired, and 429 without auto-retry', () => {
    const fixture = TestBed.createComponent(PublicSignPageComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne('/api/v1/public/signatures/secret-raw-token-123')
      .flush({ status: 404, detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Link de assinatura inválido ou revogado',
    );

    // 410 Canceled
    paramMap$.next(convertToParamMap({ token: 'canceled-tok' }));
    fixture.detectChanges();
    httpTesting
      .expectOne('/api/v1/public/signatures/canceled-tok')
      .flush(
        { status: 410, detail: 'Envelope was canceled by landlord' },
        { status: 410, statusText: 'Gone' },
      );
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Este envelope de assinatura foi cancelado pelo locador.',
    );

    // 410 Expired
    paramMap$.next(convertToParamMap({ token: 'expired-tok' }));
    fixture.detectChanges();
    httpTesting
      .expectOne('/api/v1/public/signatures/expired-tok')
      .flush({ status: 410, detail: 'Link expired' }, { status: 410, statusText: 'Gone' });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Este link de assinatura expirou. Solicite um novo envio ao locador.',
    );

    // 429 Rate Limit
    paramMap$.next(convertToParamMap({ token: 'limited-tok' }));
    fixture.detectChanges();
    httpTesting.expectOne('/api/v1/public/signatures/limited-tok').flush(
      { status: 429, detail: 'Rate limit exceeded' },
      {
        status: 429,
        statusText: 'Too Many Requests',
        headers: new HttpHeaders({ 'Retry-After': '40' }),
      },
    );
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('40 segundos');
    expect(httpTesting.match('/api/v1/public/signatures/limited-tok').length).toBe(0);
  });

  it('revokes Blob PDF preview Object URL cleanly on component destroy', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:public-pdf-1');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    try {
      const fixture = TestBed.createComponent(PublicSignPageComponent);
      fixture.detectChanges();
      httpTesting
        .expectOne('/api/v1/public/signatures/secret-raw-token-123')
        .flush(makePublicEnvelope());
      fixture.detectChanges();

      const cmp = fixture.componentInstance as unknown as { loadPdfPreview: () => void };
      cmp.loadPdfPreview();

      const docReq = httpTesting.expectOne(
        '/api/v1/public/signatures/secret-raw-token-123/document',
      );
      expect(docReq.request.responseType).toBe('blob');
      expect(docReq.request.headers.has('Authorization')).toBe(false);
      docReq.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
      fixture.detectChanges();

      expect(createSpy).toHaveBeenCalledTimes(1);
      fixture.destroy();
      expect(revokeSpy).toHaveBeenCalledWith('blob:public-pdf-1');
    } finally {
      createSpy.mockRestore();
      revokeSpy.mockRestore();
    }
  });
});
