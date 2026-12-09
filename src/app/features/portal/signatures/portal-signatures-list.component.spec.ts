import { registerLocaleData } from '@angular/common';
import { HttpHeaders, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { PortalEnvelopeResponse } from '../../../core/signatures/signature.models';
import { PortalSignaturesListComponent } from './portal-signatures-list.component';

registerLocaleData(localePt, 'pt-BR');

const PENDING_FOR_ME: PortalEnvelopeResponse = {
  id: 'env-p1',
  signature_mode: 'NATIVE_ADVANCED',
  document_type: 'LEASE_CONTRACT',
  lease_id: 'lease-1',
  title: 'Contrato de Locação — Kitnet 04',
  status: 'PENDING',
  original_sha256: 'a'.repeat(64),
  tsa_status: 'NONE',
  expires_at: '2026-12-23T15:00:00Z',
  signed_pdf_ready: false,
  consent_version: 'v1',
  consent_text: 'Termo legal.',
  my_signer_id: 'sig-me',
  my_role: 'TENANT',
  my_status: 'PENDING',
  my_phone_masked: '+55 ** *****-1234',
  otp_channel: 'WHATSAPP',
  created_at: '2026-12-08T10:00:00Z',
};

const COMPLETED_ENV: PortalEnvelopeResponse = {
  ...PENDING_FOR_ME,
  id: 'env-p2',
  document_type: 'READJUSTMENT_AMENDMENT',
  title: 'Termo Aditivo 2026',
  status: 'COMPLETED',
  my_status: 'SIGNED',
  my_signed_at: '2026-12-08T11:00:00Z',
  final_sha256: 'b'.repeat(64),
  tsa_status: 'STAMPED',
  completed_at: '2026-12-08T12:00:00Z',
  signed_pdf_ready: true,
};

describe('PortalSignaturesListComponent', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalSignaturesListComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('lists portal envelopes with action badges, quick sealed PDF button, and empty state', () => {
    const fixture = TestBed.createComponent(PortalSignaturesListComponent);
    fixture.detectChanges();

    const listReq = httpTesting.expectOne((r) => r.url === '/api/v1/portal/signatures');
    expect(listReq.request.method).toBe('GET');
    listReq.flush({ data: [PENDING_FOR_ME, COMPLETED_ENV], total: 2, limit: 20, offset: 0 });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Contrato de Locação — Kitnet 04');
    expect(text).toContain('Sua assinatura pendente');
    expect(text).toContain('Concluído e Selado');
    expect(text).toContain('Abrir / Assinar');
    expect(text).toContain('Baixar PDF Assinado');

    // Switch filter to PENDING -> sends status=PENDING once
    const cmp = fixture.componentInstance as unknown as {
      onFilterChange: (f: 'ALL' | 'PENDING' | 'COMPLETED' | 'CLOSED') => void;
    };
    cmp.onFilterChange('PENDING');

    const pendingReq = httpTesting.expectOne(
      (r) => r.url === '/api/v1/portal/signatures' && r.params.get('status') === 'PENDING',
    );
    pendingReq.flush({ data: [], total: 0, limit: 20, offset: 0 });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Nenhum documento para assinatura no momento.',
    );
  });

  it('handles 429 rate limiting without auto-retry and revokes Blob URL when downloading sealed PDF', () => {
    vi.useFakeTimers();
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:portal-list-pdf');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      const fixture = TestBed.createComponent(PortalSignaturesListComponent);
      fixture.detectChanges();

      httpTesting
        .expectOne((r) => r.url === '/api/v1/portal/signatures')
        .flush(
          { status: 429, title: 'Too Many Requests', detail: 'Rate limit exceeded' },
          {
            status: 429,
            statusText: 'Too Many Requests',
            headers: new HttpHeaders({ 'Retry-After': '25' }),
          },
        );
      fixture.detectChanges();

      expect(httpTesting.match('/api/v1/portal/signatures').length).toBe(0);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('25 segundos');

      const cmp = fixture.componentInstance as unknown as {
        downloadSignedPdf: (env: PortalEnvelopeResponse) => void;
      };
      cmp.downloadSignedPdf(COMPLETED_ENV);

      const docReq = httpTesting.expectOne(
        (r) =>
          r.url === '/api/v1/portal/signatures/env-p2/document' &&
          r.params.get('version') === 'signed',
      );
      expect(docReq.request.responseType).toBe('blob');
      docReq.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));

      expect(createSpy).toHaveBeenCalledTimes(1);
      vi.runAllTimers();
      expect(revokeSpy).toHaveBeenCalledWith('blob:portal-list-pdf');
    } finally {
      createSpy.mockRestore();
      revokeSpy.mockRestore();
      clickSpy.mockRestore();
      vi.useRealTimers();
    }
  });
});
