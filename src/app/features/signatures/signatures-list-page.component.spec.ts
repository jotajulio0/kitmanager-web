import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { UserRole } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { EnvelopeResponse } from '../../core/signatures/signature.models';
import { SignaturesListPageComponent } from './signatures-list-page.component';

registerLocaleData(localePt, 'pt-BR');

const SAMPLE_ENVELOPE: EnvelopeResponse = {
  id: 'env-1',
  organization_id: 'org-1',
  signature_mode: 'NATIVE_ADVANCED',
  document_type: 'LEASE_CONTRACT',
  lease_id: 'lease-12345678',
  title: 'Contrato Kitnet 01 — Maria Oliveira',
  status: 'COMPLETED',
  original_sha256: 'a'.repeat(64),
  original_size_bytes: 12000,
  final_sha256: 'b'.repeat(64),
  signed_size_bytes: 14500,
  tsa_status: 'STAMPED',
  tsa_authority_url: 'https://tsa.example.com',
  tsa_stamped_at: '2026-12-08T15:00:00Z',
  sealing_attempts: 1,
  expires_at: '2026-12-23T15:00:00Z',
  completed_at: '2026-12-08T15:00:00Z',
  consent_version: 'v1',
  consent_text: 'Termo de assinatura.',
  signers: [
    {
      id: 'sig-1',
      role: 'LANDLORD',
      full_name: 'Ana Admin',
      cpf_masked: '***.982.247-**',
      phone_masked: '+55 ** *****-1111',
      status: 'SIGNED',
      created_at: '2026-12-08T14:00:00Z',
    },
    {
      id: 'sig-2',
      role: 'TENANT',
      full_name: 'Maria Oliveira',
      cpf_masked: '***.444.777-**',
      phone_masked: '+55 ** *****-2222',
      status: 'PENDING',
      created_at: '2026-12-08T14:00:00Z',
    },
  ],
  created_at: '2026-12-08T14:00:00Z',
  updated_at: '2026-12-08T15:00:00Z',
};

describe('SignaturesListPageComponent', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;

  function setup(role: UserRole, queryParams: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [SignaturesListPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
      ],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);

    authStore.login({ email: 'user@kitnets.com', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'tok',
      token_type: 'Bearer',
      expires_at: '2026-12-09T23:00:00Z',
      user: {
        id: 'u1',
        organization_id: 'org-1',
        name: 'Ana Admin',
        email: 'user@kitnets.com',
        role,
      },
    });
  }

  afterEach(() => {
    httpTesting.verify();
  });

  it('hides Novo Envelope button for VIEWER while rendering table data, progress, and RFC 3161 badge', () => {
    setup('VIEWER');
    const fixture = TestBed.createComponent(SignaturesListPageComponent);
    fixture.detectChanges();

    const listReq = httpTesting.expectOne((r) => r.url === '/api/v1/signatures');
    expect(listReq.request.params.get('limit')).toBe('20');
    expect(listReq.request.params.get('offset')).toBe('0');
    listReq.flush({ data: [SAMPLE_ENVELOPE], total: 1, limit: 20, offset: 0 });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Contrato Kitnet 01 — Maria Oliveira');
    expect(text).toContain('1/2 assinado');
    expect(text).toContain('RFC 3161');
    expect(text).toContain('Detalhes');
    expect(text).not.toContain('Novo Envelope');
  });

  it('shows Novo Envelope for ADMIN/MANAGER and forwards lease_id query param and filter changes', () => {
    setup('MANAGER', { lease_id: 'lease-12345678' });
    const fixture = TestBed.createComponent(SignaturesListPageComponent);
    fixture.detectChanges();

    const initialReq = httpTesting.expectOne((r) => r.url === '/api/v1/signatures');
    expect(initialReq.request.params.get('lease_id')).toBe('lease-12345678');
    initialReq.flush({ data: [SAMPLE_ENVELOPE], total: 1, limit: 20, offset: 0 });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Novo Envelope');
    expect(text).toContain('Contrato: lease-12');

    // Trigger filter change -> resets offset to 0 and sends new query params
    const cmp = fixture.componentInstance as unknown as {
      documentTypeFilter: { set: (v: string) => void };
      statusFilter: { set: (v: string) => void };
      onFilterChange: () => void;
    };
    cmp.documentTypeFilter.set('READJUSTMENT_AMENDMENT');
    cmp.statusFilter.set('PENDING');
    cmp.onFilterChange();

    const filteredReq = httpTesting.expectOne((r) => r.url === '/api/v1/signatures');
    expect(filteredReq.request.params.get('document_type')).toBe('READJUSTMENT_AMENDMENT');
    expect(filteredReq.request.params.get('status')).toBe('PENDING');
    expect(filteredReq.request.params.get('lease_id')).toBe('lease-12345678');
    filteredReq.flush({ data: [], total: 0, limit: 20, offset: 0 });
  });
});
