import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { BehaviorSubject } from 'rxjs';
import { UserRole } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { EnvelopeResponse } from '../../core/signatures/signature.models';
import { SignatureDetailPageComponent } from './signature-detail-page.component';

registerLocaleData(localePt, 'pt-BR');

function makeEnvelope(overrides: Partial<EnvelopeResponse> = {}): EnvelopeResponse {
  return {
    id: 'env-100',
    organization_id: 'org-1',
    signature_mode: 'NATIVE_ADVANCED',
    document_type: 'LEASE_CONTRACT',
    lease_id: 'lease-1',
    title: 'Contrato Kitnet 04',
    status: 'PENDING',
    original_sha256: 'a'.repeat(64),
    original_size_bytes: 18500,
    tsa_status: 'NONE',
    sealing_attempts: 0,
    expires_at: '2026-12-23T15:00:00Z',
    consent_version: 'v1',
    consent_text: 'Concordo com a assinatura eletrônica avançada.',
    signers: [
      {
        id: 'sig-landlord',
        role: 'LANDLORD',
        full_name: 'Ana Locadora',
        cpf_masked: '***.982.247-**',
        phone_masked: '+55 ** *****-4321',
        status: 'PENDING',
        created_at: '2026-12-08T14:00:00Z',
      },
      {
        id: 'sig-tenant',
        role: 'TENANT',
        full_name: 'Maria Oliveira',
        cpf_masked: '***.444.777-**',
        phone_masked: '+55 ** *****-7777',
        status: 'PENDING',
        created_at: '2026-12-08T14:00:00Z',
      },
    ],
    events: [
      {
        id: 'evt-1',
        event_type: 'ENVELOPE_CREATED',
        actor_type: 'STAFF',
        ip_address: '187.10.20.30',
        created_at: '2026-12-08T14:00:00Z',
      },
    ],
    created_at: '2026-12-08T14:00:00Z',
    updated_at: '2026-12-08T14:00:00Z',
    ...overrides,
  };
}

describe('SignatureDetailPageComponent', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;
  let confirmationService: ConfirmationService;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function setup(role: UserRole, id = 'env-100') {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id }));

    TestBed.configureTestingModule({
      imports: [SignatureDetailPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        ConfirmationService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
          },
        },
      ],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);
    confirmationService = TestBed.inject(ConfirmationService);

    authStore.login({ email: 'user@kitnets.com', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'tok',
      token_type: 'Bearer',
      expires_at: '2026-12-09T23:00:00Z',
      user: {
        id: 'u1',
        organization_id: 'org-1',
        name: 'Usuário Teste',
        email: 'user@kitnets.com',
        role,
      },
    });
  }

  afterEach(() => {
    httpTesting.verify();
  });

  it('fetches envelope strictly ONCE on init (no duplicate requests) and hides mutating controls for VIEWER', () => {
    setup('VIEWER');
    const fixture = TestBed.createComponent(SignatureDetailPageComponent);
    fixture.detectChanges();

    const getReqs = httpTesting.match('/api/v1/signatures/env-100');
    expect(getReqs.length).toBe(1);
    getReqs[0].flush(makeEnvelope({ status: 'PENDING' }));

    // Re-emitting the same route param must NOT trigger duplicate GETs
    paramMap$.next(convertToParamMap({ id: 'env-100' }));
    fixture.detectChanges();
    fixture.detectChanges();
    expect(httpTesting.match('/api/v1/signatures/env-100').length).toBe(0);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Contrato Kitnet 04');
    expect(text).toContain('Envelope criado');
    expect(text).not.toContain('Assinar como Locador');
    expect(text).not.toContain('Gerar Novo Link Público');
    expect(text).not.toContain('Cancelar Envelope');
    expect(text).not.toContain('Tentar Selagem Novamente');
  });

  it('hides Tentar Selagem Novamente for VIEWER even when envelope is SEALING', () => {
    setup('VIEWER');
    const fixture = TestBed.createComponent(SignatureDetailPageComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne('/api/v1/signatures/env-100')
      .flush(makeEnvelope({ status: 'SEALING', sealing_attempts: 2 }));
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Todas as assinaturas foram registradas com segurança');
    expect(text).not.toContain('Tentar Selagem Novamente');
  });

  it('supports Landlord signing via WhatsApp OTP, Regenerate Link, Cancel, and Retry Seal for ADMIN', () => {
    setup('ADMIN');
    const fixture = TestBed.createComponent(SignatureDetailPageComponent);
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/signatures/env-100').flush(makeEnvelope());
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Assinar como Locador');
    expect(text).toContain('Gerar Novo Link Público');
    expect(text).toContain('Cancelar Envelope');

    const cmp = fixture.componentInstance as unknown as {
      toggleSigningPanel: () => void;
      confirmRegenerateLink: (signer: NonNullable<EnvelopeResponse['signers']>[number]) => void;
      openCancelDialog: () => void;
      cancelReason: { set: (v: string) => void };
      submitCancel: () => void;
      retrySealing: () => void;
      envelope: { set: (e: EnvelopeResponse) => void; (): EnvelopeResponse | null };
    };

    // 1. Landlord signing flow via SignatureSigningFormComponent
    cmp.toggleSigningPanel();
    fixture.detectChanges();

    const otpBtn = fixture.nativeElement.querySelector(
      '.km-sig-step__otp-action button',
    ) as HTMLButtonElement;
    otpBtn.click();
    const otpReq = httpTesting.expectOne('/api/v1/signatures/env-100/otp');
    expect(otpReq.request.method).toBe('POST');
    otpReq.flush({
      channel: 'WHATSAPP',
      destination_masked: '+55 ** *****-4321',
      expires_at: '2026-12-09T10:10:00Z',
      resend_available_at: '2026-12-09T10:01:00Z',
    });
    fixture.detectChanges();

    const otpInput = fixture.nativeElement.querySelector('#km-sig-otp-input') as HTMLInputElement;
    const cpfInput = fixture.nativeElement.querySelector('#km-sig-cpf-input') as HTMLInputElement;
    const checkbox = fixture.nativeElement.querySelector(
      '#km-sig-accept-terms',
    ) as HTMLInputElement;
    otpInput.value = '123456';
    otpInput.dispatchEvent(new Event('input'));
    cpfInput.value = '52998224725';
    cpfInput.dispatchEvent(new Event('input'));
    checkbox.click();
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      '.km-sig-actions button[type="submit"]',
    ) as HTMLButtonElement;
    submitBtn.click();

    const signReq = httpTesting.expectOne('/api/v1/signatures/env-100/sign');
    expect(signReq.request.method).toBe('POST');
    expect(signReq.request.body).toEqual({
      otp_code: '123456',
      cpf: '52998224725',
      accepted_terms: true,
    });
    signReq.flush(makeEnvelope());

    // Refresh triggered once after signing
    httpTesting.expectOne('/api/v1/signatures/env-100').flush(makeEnvelope());
    fixture.detectChanges();

    // 2. Regenerate Link with confirmation
    const confirmSpy = vi
      .spyOn(confirmationService, 'confirm')
      .mockImplementation((conf: Confirmation) => {
        conf.accept?.();
        return confirmationService;
      });

    const tenantSigner = makeEnvelope().signers![1];
    cmp.confirmRegenerateLink(tenantSigner);

    const regenReq = httpTesting.expectOne(
      '/api/v1/signatures/env-100/signers/sig-tenant/regenerate-link',
    );
    expect(regenReq.request.method).toBe('POST');
    regenReq.flush({
      envelope_id: 'env-100',
      signer_id: 'sig-tenant',
      public_sign_url: 'https://app.kitmanager.com.br/sign/fresh-token-999',
      expires_at: '2026-12-23T15:00:00Z',
    });
    httpTesting.expectOne('/api/v1/signatures/env-100').flush(makeEnvelope());
    fixture.detectChanges();
    confirmSpy.mockRestore();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'https://app.kitmanager.com.br/sign/fresh-token-999',
    );

    // 3. Cancel Envelope with reason
    cmp.openCancelDialog();
    cmp.cancelReason.set('Valor corrigido');
    cmp.submitCancel();

    const cancelReq = httpTesting.expectOne('/api/v1/signatures/env-100/cancel');
    expect(cancelReq.request.method).toBe('POST');
    expect(cancelReq.request.body).toEqual({ reason: 'Valor corrigido' });
    cancelReq.flush(makeEnvelope({ status: 'CANCELED', canceled_reason: 'Valor corrigido' }));
    fixture.detectChanges();
    expect(cmp.envelope()?.status).toBe('CANCELED');

    // 4. Retry Seal when SEALING
    cmp.envelope.set(makeEnvelope({ status: 'SEALING', sealing_attempts: 2 }));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Tentar Selagem Novamente',
    );

    cmp.retrySealing();
    const retryReq = httpTesting.expectOne('/api/v1/signatures/env-100/retry-seal');
    expect(retryReq.request.method).toBe('POST');
    retryReq.flush(
      makeEnvelope({
        status: 'COMPLETED',
        final_sha256: 'c'.repeat(64),
        tsa_status: 'STAMPED',
      }),
    );
    fixture.detectChanges();
    expect(cmp.envelope()?.status).toBe('COMPLETED');
  });

  it('recovers route navigation after an error, renders Abrir Verificação, and revokes Blob preview URL on close/destroy', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:staff-preview-1');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    try {
      setup('VIEWER', 'env-missing');
      const fixture = TestBed.createComponent(SignatureDetailPageComponent);
      fixture.detectChanges();

      httpTesting
        .expectOne('/api/v1/signatures/env-missing')
        .flush(
          { status: 404, detail: 'Envelope not found' },
          { status: 404, statusText: 'Not Found' },
        );
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'Envelope não encontrado',
      );

      // Navigating to another envelope ID MUST still work after a 404 error
      paramMap$.next(convertToParamMap({ id: 'env-200' }));
      fixture.detectChanges();

      httpTesting.expectOne('/api/v1/signatures/env-200').flush(
        makeEnvelope({
          id: 'env-200',
          status: 'COMPLETED',
          final_sha256: 'd'.repeat(64),
          verify_url: `https://app.kitmanager.com.br/verify/${'d'.repeat(64)}`,
        }),
      );
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('Abrir Verificação');
      expect(text).toContain(`https://app.kitmanager.com.br/verify/${'d'.repeat(64)}`);

      const cmp = fixture.componentInstance as unknown as {
        openPreview: (v: 'original' | 'signed') => void;
        closePreview: () => void;
      };
      cmp.openPreview('signed');
      const docReq = httpTesting.expectOne(
        (r) =>
          r.url === '/api/v1/signatures/env-200/document' && r.params.get('version') === 'signed',
      );
      expect(docReq.request.responseType).toBe('blob');
      docReq.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
      fixture.detectChanges();

      expect(createSpy).toHaveBeenCalledTimes(1);
      cmp.closePreview();
      expect(revokeSpy).toHaveBeenCalledWith('blob:staff-preview-1');
      fixture.destroy();
    } finally {
      createSpy.mockRestore();
      revokeSpy.mockRestore();
    }
  });
});
