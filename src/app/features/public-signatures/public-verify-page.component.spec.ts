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
import { PublicVerifyResponse } from '../../core/signatures/signature.models';
import { PublicVerifyPageComponent } from './public-verify-page.component';

registerLocaleData(localePt, 'pt-BR');

const HELLO_SHA256 = 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9';
const ORIG_SHA256 = 'a'.repeat(64);

const VALID_VERIFY_RESPONSE: PublicVerifyResponse = {
  valid: true,
  status: 'COMPLETED',
  signature_mode: 'NATIVE_ADVANCED',
  document_type: 'LEASE_CONTRACT',
  title: 'Contrato Kitnet 04',
  organization_name: 'Residencial Flores',
  original_sha256: ORIG_SHA256,
  final_sha256: HELLO_SHA256,
  completed_at: '2026-12-08T16:00:00Z',
  tsa_status: 'STAMPED',
  tsa_authority_url: 'https://freetsa.org/tsr',
  tsa_stamped_at: '2026-12-08T16:00:02Z',
  signers: [
    {
      role: 'LANDLORD',
      masked_name: 'Ana S***',
      masked_cpf: '***.***.***-25',
      status: 'SIGNED',
      signed_at: '2026-12-08T15:30:00Z',
      signed_via: 'STAFF',
      otp_channel: 'WHATSAPP',
    },
    {
      role: 'TENANT',
      masked_name: 'João C*** S***',
      masked_cpf: '***.***.***-35',
      status: 'SIGNED',
      signed_at: '2026-12-08T15:59:00Z',
      signed_via: 'PORTAL',
      otp_channel: 'WHATSAPP',
    },
  ],
};

describe('PublicVerifyPageComponent', () => {
  let httpTesting: HttpTestingController;
  let staffAuthStore: AuthStore;
  let portalAuthStore: PortalAuthStore;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  function setup(initialHash?: string) {
    paramMap$ = new BehaviorSubject(convertToParamMap(initialHash ? { hash: initialHash } : {}));

    TestBed.configureTestingModule({
      imports: [PublicVerifyPageComponent],
      providers: [
        provideRouter([
          { path: 'verify', component: PublicVerifyPageComponent },
          { path: 'verify/:hash', component: PublicVerifyPageComponent },
        ]),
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
    });

    httpTesting = TestBed.inject(HttpTestingController);
    staffAuthStore = TestBed.inject(AuthStore);
    portalAuthStore = TestBed.inject(PortalAuthStore);

    // Seed both sessions to guarantee ZERO Authorization headers on /api/v1/signatures/verify/*
    staffAuthStore.login({ email: 'ana@kitnets.com', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'staff-jwt',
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
      access_token: 'portal-jwt',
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
  }

  afterEach(() => {
    httpTesting.verify();
  });

  it('auto-verifies :hash route param with ZERO auth headers and renders valid COMPLETED result with TSA & LGPD signers', () => {
    setup(HELLO_SHA256);
    const fixture = TestBed.createComponent(PublicVerifyPageComponent);
    fixture.detectChanges();

    const verifyReq = httpTesting.expectOne(`/api/v1/signatures/verify/${HELLO_SHA256}`);
    expect(verifyReq.request.method).toBe('GET');
    expect(verifyReq.request.headers.has('Authorization')).toBe(false);
    expect(verifyReq.request.withCredentials).toBe(false);
    verifyReq.flush(VALID_VERIFY_RESPONSE);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Documento Autêntico e Criptograficamente Selado');
    expect(text).toContain('Correspondência exata com o PDF Final Selado');
    expect(text).toContain('https://freetsa.org/tsr');
    expect(text).toContain('João C*** S***');
    expect(text).toContain('***.***.***-35');
    expect(text).toContain('WhatsApp');
  });

  it('computes SHA-256 locally via Web Crypto API on PDF selection and verifies without uploading the file', async () => {
    setup();
    const fixture = TestBed.createComponent(PublicVerifyPageComponent);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      processLocalPdfFile: (file: File) => Promise<void>;
    };

    const localPdf = new File(['hello world'], 'contrato-selado.pdf', {
      type: 'application/pdf',
    });
    await cmp.processLocalPdfFile(localPdf);

    // Must call GET /api/v1/signatures/verify/{computedSha256} (never POST/upload!)
    const verifyReq = httpTesting.expectOne(`/api/v1/signatures/verify/${HELLO_SHA256}`);
    expect(verifyReq.request.method).toBe('GET');
    expect(verifyReq.request.headers.has('Authorization')).toBe(false);
    verifyReq.flush(VALID_VERIFY_RESPONSE);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('contrato-selado.pdf');
    expect(text).toContain('Documento Autêntico e Criptograficamente Selado');
  });

  it('renders valid=false (PENDING) notice and 404 tampered/unknown document card cleanly', () => {
    setup(ORIG_SHA256);
    const fixture = TestBed.createComponent(PublicVerifyPageComponent);
    fixture.detectChanges();

    httpTesting.expectOne(`/api/v1/signatures/verify/${ORIG_SHA256}`).flush({
      ...VALID_VERIFY_RESPONSE,
      valid: false,
      status: 'PENDING',
      final_sha256: undefined,
      completed_at: undefined,
      tsa_status: 'NONE',
    });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Documento registrado, mas ainda não concluído/selado',
    );

    // Now test 404 Not Found
    const unknownHash = '9'.repeat(64);
    paramMap$.next(convertToParamMap({ hash: unknownHash }));
    fixture.detectChanges();

    httpTesting
      .expectOne(`/api/v1/signatures/verify/${unknownHash}`)
      .flush(
        { status: 404, detail: 'Document hash not found' },
        { status: 404, statusText: 'Not Found' },
      );
    fixture.detectChanges();

    const notFoundText = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(notFoundText).toContain('Documento não encontrado ou alterado');
    expect(notFoundText).toContain('Qualquer alteração de 1 byte no arquivo invalida o hash.');
  });

  it('rejects malformed hashes, non-PDF and >15 MiB files locally, deduplicates :hash params, and handles 429 without auto-retry', async () => {
    setup('not-a-valid-sha256');
    const fixture = TestBed.createComponent(PublicVerifyPageComponent);
    fixture.detectChanges();

    // Malformed route hash must NOT issue an HTTP call
    expect(httpTesting.match((r) => r.url.startsWith('/api/v1/signatures/verify/')).length).toBe(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Hash SHA-256 malformado');

    const cmp = fixture.componentInstance as unknown as {
      processLocalPdfFile: (file: File) => Promise<void>;
    };

    // Non-PDF file rejected client-side
    const txtFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    await cmp.processLocalPdfFile(txtFile);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Selecione apenas arquivos no formato PDF',
    );

    // Oversized (> 15 MiB) PDF rejected client-side without hashing or uploading
    const fakeLargePdf = {
      name: 'gigante.pdf',
      type: 'application/pdf',
      size: 16 * 1024 * 1024,
    } as File;
    await cmp.processLocalPdfFile(fakeLargePdf);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('limite máximo de 15 MiB');
    expect(httpTesting.match((r) => r.url.startsWith('/api/v1/signatures/verify/')).length).toBe(0);

    // Valid hash -> 429 without auto-retry and duplicate param emission triggers 0 extra GETs
    paramMap$.next(convertToParamMap({ hash: HELLO_SHA256 }));
    fixture.detectChanges();
    const rateReq = httpTesting.expectOne(`/api/v1/signatures/verify/${HELLO_SHA256}`);
    rateReq.flush(
      { status: 429, title: 'Too Many Requests', detail: 'Rate limit exceeded' },
      {
        status: 429,
        statusText: 'Too Many Requests',
        headers: new HttpHeaders({ 'Retry-After': '50' }),
      },
    );
    fixture.detectChanges();

    paramMap$.next(convertToParamMap({ hash: HELLO_SHA256 }));
    fixture.detectChanges();
    expect(httpTesting.match(`/api/v1/signatures/verify/${HELLO_SHA256}`).length).toBe(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('50 segundos');
  });
});
