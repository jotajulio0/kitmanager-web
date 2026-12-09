import { registerLocaleData } from '@angular/common';
import { HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject } from 'rxjs';
import { PortalEnvelopeResponse } from '../../../core/signatures/signature.models';
import { PortalSignatureDetailComponent } from './portal-signature-detail.component';

registerLocaleData(localePt, 'pt-BR');

function makePortalEnvelope(
  overrides: Partial<PortalEnvelopeResponse> = {},
): PortalEnvelopeResponse {
  return {
    id: 'env-portal-1',
    signature_mode: 'NATIVE_ADVANCED',
    document_type: 'LEASE_CONTRACT',
    lease_id: 'lease-1',
    title: 'Contrato Kitnet 04',
    status: 'PENDING',
    original_sha256: 'a'.repeat(64),
    tsa_status: 'NONE',
    expires_at: '2026-12-23T15:00:00Z',
    signed_pdf_ready: false,
    consent_version: 'v1',
    consent_text: 'Declaro concordar integralmente com a assinatura eletrônica avançada.',
    my_signer_id: 'signer-tenant-1',
    my_role: 'TENANT',
    my_status: 'PENDING',
    my_phone_masked: '+55 ** *****-9876',
    otp_channel: 'WHATSAPP',
    other_signers: [
      {
        role: 'LANDLORD',
        masked_name: 'Ana S***',
        status: 'PENDING',
      },
    ],
    created_at: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

describe('PortalSignatureDetailComponent', () => {
  let httpTesting: HttpTestingController;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: 'env-portal-1' }));

    await TestBed.configureTestingModule({
      imports: [PortalSignatureDetailComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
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
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('issues strictly ONE GET /api/v1/portal/signatures/{id} on init (anti-loop regression guard)', () => {
    const fixture = TestBed.createComponent(PortalSignatureDetailComponent);
    fixture.detectChanges();

    const getCalls = httpTesting.match('/api/v1/portal/signatures/env-portal-1');
    expect(getCalls.length).toBe(1);
    getCalls[0].flush(makePortalEnvelope());

    // Repeated change detection cycles & duplicate param emissions MUST NOT trigger extra GETs
    fixture.detectChanges();
    paramMap$.next(convertToParamMap({ id: 'env-portal-1' }));
    fixture.detectChanges();
    fixture.detectChanges();

    expect(httpTesting.match('/api/v1/portal/signatures/env-portal-1').length).toBe(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Contrato Kitnet 04');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ana S***');
  });

  it('completes WhatsApp OTP -> signDocument flow and updates UI directly without any extra GET', () => {
    const fixture = TestBed.createComponent(PortalSignatureDetailComponent);
    fixture.detectChanges();
    httpTesting.expectOne('/api/v1/portal/signatures/env-portal-1').flush(makePortalEnvelope());
    fixture.detectChanges();

    // 1. Request WhatsApp OTP
    const otpBtn = fixture.nativeElement.querySelector(
      '.km-sig-step__otp-action button',
    ) as HTMLButtonElement;
    otpBtn.click();

    const otpReq = httpTesting.expectOne('/api/v1/portal/signatures/env-portal-1/otp');
    expect(otpReq.request.method).toBe('POST');
    otpReq.flush({
      channel: 'WHATSAPP',
      destination_masked: '+55 ** *****-9876',
      expires_at: '2026-12-09T10:10:00Z',
      resend_available_at: '2026-12-09T10:01:00Z',
    });
    fixture.detectChanges();

    // 2. Fill OTP + CPF + accept legal consent and submit
    const otpInput = fixture.nativeElement.querySelector('#km-sig-otp-input') as HTMLInputElement;
    const cpfInput = fixture.nativeElement.querySelector('#km-sig-cpf-input') as HTMLInputElement;
    const checkbox = fixture.nativeElement.querySelector(
      '#km-sig-accept-terms',
    ) as HTMLInputElement;

    otpInput.value = '654321';
    otpInput.dispatchEvent(new Event('input'));
    cpfInput.value = '52998224725';
    cpfInput.dispatchEvent(new Event('input'));
    checkbox.click();
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      '.km-sig-actions button[type="submit"]',
    ) as HTMLButtonElement;
    submitBtn.click();

    const signReq = httpTesting.expectOne('/api/v1/portal/signatures/env-portal-1/sign');
    expect(signReq.request.method).toBe('POST');
    expect(signReq.request.body).toEqual({
      otp_code: '654321',
      cpf: '52998224725',
      accepted_terms: true,
    });

    signReq.flush(
      makePortalEnvelope({
        status: 'COMPLETED',
        my_status: 'SIGNED',
        my_signed_at: '2026-12-08T16:00:00Z',
        final_sha256: 'c'.repeat(64),
        tsa_status: 'STAMPED',
        completed_at: '2026-12-08T16:00:05Z',
        signed_pdf_ready: true,
      }),
    );
    fixture.detectChanges();

    // ZERO redundant GETs after signing!
    expect(httpTesting.match('/api/v1/portal/signatures/env-portal-1').length).toBe(0);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Documento Assinado e Selado');
    expect(text).toContain('Baixar PDF Assinado (com Manifesto)');
    expect(text).toContain('Verificar autenticidade');
  });

  it('revokes Blob PDF preview Object URL cleanly on component destroy', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:portal-preview-1');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    try {
      const fixture = TestBed.createComponent(PortalSignatureDetailComponent);
      fixture.detectChanges();
      httpTesting.expectOne('/api/v1/portal/signatures/env-portal-1').flush(makePortalEnvelope());
      fixture.detectChanges();

      const cmp = fixture.componentInstance as unknown as {
        loadPdfPreview: () => void;
      };
      cmp.loadPdfPreview();

      const docReq = httpTesting.expectOne(
        (r) =>
          r.url === '/api/v1/portal/signatures/env-portal-1/document' &&
          r.params.get('version') === 'original',
      );
      expect(docReq.request.responseType).toBe('blob');
      docReq.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
      fixture.detectChanges();

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(fixture.nativeElement.querySelector('iframe.km-portal-pdf-frame')).not.toBeNull();

      fixture.destroy();
      expect(revokeSpy).toHaveBeenCalledWith('blob:portal-preview-1');
    } finally {
      createSpy.mockRestore();
      revokeSpy.mockRestore();
    }
  });

  it('shows friendly pt-BR rate-limit message on 429 Too Many Requests without auto-retrying', () => {
    const fixture = TestBed.createComponent(PortalSignatureDetailComponent);
    fixture.detectChanges();

    const getReq = httpTesting.expectOne('/api/v1/portal/signatures/env-portal-1');
    getReq.flush(
      {
        status: 429,
        title: 'Too Many Requests',
        detail: 'Rate limit exceeded',
      },
      {
        status: 429,
        statusText: 'Too Many Requests',
        headers: new HttpHeaders({ 'Retry-After': '35' }),
      },
    );
    fixture.detectChanges();

    // Must NOT auto-retry on 429
    expect(httpTesting.match('/api/v1/portal/signatures/env-portal-1').length).toBe(0);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('35 segundos');
    expect(text).toContain('Aguarde para tentar novamente');
  });
});
