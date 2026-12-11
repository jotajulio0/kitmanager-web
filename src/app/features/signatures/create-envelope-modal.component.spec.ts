import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import {
  AttachmentResponse,
  LeaseReadjustmentResponse,
  LeaseResponse,
  TenantResponse,
  UnitResponse,
} from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { EnvelopeResponse } from '../../core/signatures/signature.models';
import { CreateEnvelopeModalComponent } from './create-envelope-modal.component';

registerLocaleData(localePt, 'pt-BR');

const SAMPLE_LEASE: LeaseResponse = {
  id: 'lease-1',
  organization_id: 'org-1',
  unit_id: 'unit-1',
  tenant_id: 'tenant-1',
  start_date: '2026-01-01',
  end_date: '2026-12-31',
  rent_amount_cents: 120000,
  condo_fee_cents: 15000,
  iptu_fee_cents: 0,
  due_day: 10,
  readjustment_index: 'IPCA',
  guarantee_type: 'DEPOSIT',
  deposit_amount_cents: 120000,
  status: 'ACTIVE',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const SAMPLE_UNIT: UnitResponse = {
  id: 'unit-1',
  organization_id: 'org-1',
  property_id: 'prop-1',
  identifier: 'Kitnet 01',
  area_sqm: 28,
  is_furnished: true,
  base_rent_cents: 120000,
  condo_fee_cents: 15000,
  water_meter_code: null,
  electricity_meter_code: null,
  status: 'OCCUPIED',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const SAMPLE_TENANT: TenantResponse = {
  id: 'tenant-1',
  organization_id: 'org-1',
  full_name: 'Maria Oliveira',
  cpf: '11144477735',
  document_type: 'CPF',
  rg: null,
  phone: '11988887777',
  email: 'maria@email.com',
  emergency_contact_name: null,
  emergency_contact_phone: null,
  profession: null,
  monthly_income_cents: 450000,
  whatsapp_notifications_enabled: true,
  whatsapp_opt_in_at: null,
  anonymized_at: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const SAMPLE_READJUSTMENT: LeaseReadjustmentResponse = {
  id: 'readj-1',
  organization_id: 'org-1',
  lease_id: 'lease-1',
  previous_rent_cents: 120000,
  new_rent_cents: 126000,
  rent_delta_cents: 6000,
  index_code: 'IPCA',
  applied_rate_micros: 50000,
  applied_rate_percent: '5.00%',
  period_start: '2025-12-01',
  period_end: '2026-11-01',
  effective_month: '2026-12-01',
  notes: null,
  applied_by: 'u1',
  applied_at: '2026-12-01T10:00:00Z',
};

const SAMPLE_ATTACHMENTS: AttachmentResponse[] = [
  {
    id: 'att-pdf-in',
    organization_id: 'org-1',
    entity_type: 'UNIT',
    entity_id: 'unit-1',
    category: 'INSPECTION_IN',
    file_name: 'laudo-entrada.pdf',
    content_type: 'application/pdf',
    size_bytes: 50000,
    uploaded_by: 'u1',
    created_at: '2026-01-01T10:00:00Z',
  },
  {
    id: 'att-img',
    organization_id: 'org-1',
    entity_type: 'UNIT',
    entity_id: 'unit-1',
    category: 'INSPECTION_IN',
    file_name: 'foto-sala.jpg',
    content_type: 'image/jpeg',
    size_bytes: 20000,
    uploaded_by: 'u1',
    created_at: '2026-01-01T10:00:00Z',
  },
  {
    id: 'att-other-pdf',
    organization_id: 'org-1',
    entity_type: 'UNIT',
    entity_id: 'unit-1',
    category: 'OTHER',
    file_name: 'manual.pdf',
    content_type: 'application/pdf',
    size_bytes: 15000,
    uploaded_by: 'u1',
    created_at: '2026-01-01T10:00:00Z',
  },
];

describe('CreateEnvelopeModalComponent', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreateEnvelopeModalComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);

    authStore.login({ email: 'ana@kitnets.com.br', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'tok',
      token_type: 'Bearer',
      expires_at: '2026-12-09T23:00:00Z',
      user: {
        id: 'u1',
        organization_id: 'org-1',
        name: 'Ana Locadora',
        email: 'ana@kitnets.com.br',
        role: 'ADMIN',
      },
    });
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function flushCatalog(envelopes: EnvelopeResponse[] = []): void {
    httpTesting
      .expectOne((r) => r.url === '/api/v1/leases')
      .flush({ data: [SAMPLE_LEASE], limit: 100, offset: 0 });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/units')
      .flush({ data: [SAMPLE_UNIT], limit: 100, offset: 0 });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/tenants')
      .flush({ data: [SAMPLE_TENANT], limit: 100, offset: 0 });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/signatures')
      .flush({ data: envelopes, total: envelopes.length, limit: 100, offset: 0 });
  }

  it('enforces max 3 additional signers and required readjustment_id / inspection PDF attachment_id per document_type', () => {
    const fixture = TestBed.createComponent(CreateEnvelopeModalComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    flushCatalog();
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      form: CreateEnvelopeModalComponent['form'];
      additionalSignersArray: CreateEnvelopeModalComponent['additionalSignersArray'];
      inspectionAttachments: () => readonly AttachmentResponse[];
      addAdditionalSigner: () => void;
      onLeaseChange: (id: string) => void;
      onDocumentTypeChange: (t: string) => void;
    };

    // Pre-fills staff name and email from AuthStore
    expect(cmp.form.controls.landlord_signer.controls.full_name.value).toBe('Ana Locadora');
    expect(cmp.form.controls.landlord_signer.controls.email.value).toBe('ana@kitnets.com.br');

    // Enforce max 3 additional signers
    cmp.addAdditionalSigner();
    cmp.addAdditionalSigner();
    cmp.addAdditionalSigner();
    cmp.addAdditionalSigner(); // 4th must be ignored
    expect(cmp.additionalSignersArray.length).toBe(3);

    // Select lease and switch to READJUSTMENT_AMENDMENT -> readjustment_id becomes required
    cmp.form.controls.lease_id.setValue('lease-1');
    cmp.onLeaseChange('lease-1');
    cmp.form.controls.document_type.setValue('READJUSTMENT_AMENDMENT');
    cmp.onDocumentTypeChange('READJUSTMENT_AMENDMENT');

    httpTesting
      .expectOne('/api/v1/leases/lease-1/readjustments')
      .flush({ data: [SAMPLE_READJUSTMENT] });
    expect(cmp.form.controls.readjustment_id.invalid).toBe(true);

    // Switch to INSPECTION_REPORT -> filters strictly to PDF + INSPECTION_IN/INSPECTION_OUT
    cmp.form.controls.document_type.setValue('INSPECTION_REPORT');
    cmp.onDocumentTypeChange('INSPECTION_REPORT');

    httpTesting.expectOne('/api/v1/units/unit-1/attachments').flush({ data: SAMPLE_ATTACHMENTS });
    expect(cmp.inspectionAttachments().map((a) => a.id)).toEqual(['att-pdf-in']);
    expect(cmp.form.controls.attachment_id.invalid).toBe(true);
  });

  it('submits strict CreateEnvelopeRequest and renders One-Time Public Links confirmation view after 201 Created', () => {
    const fixture = TestBed.createComponent(CreateEnvelopeModalComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('initialDocumentType', 'LEASE_CONTRACT');
    fixture.componentRef.setInput('initialLeaseId', 'lease-1');
    fixture.detectChanges();
    flushCatalog();
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      form: CreateEnvelopeModalComponent['form'];
      submit: () => void;
    };

    cmp.form.controls.landlord_signer.patchValue({
      full_name: 'Ana Locadora',
      cpf: '529.982.247-25',
      phone: '(11) 98765-4321',
      email: 'ana@kitnets.com.br',
    });

    const createdSpy = vi.fn();
    fixture.componentInstance.created.subscribe(createdSpy);

    cmp.submit();

    const postReq = httpTesting.expectOne('/api/v1/signatures');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      document_type: 'LEASE_CONTRACT',
      lease_id: 'lease-1',
      expires_in_days: 15,
      landlord_signer: {
        full_name: 'Ana Locadora',
        cpf: '52998224725',
        phone: '11987654321',
        email: 'ana@kitnets.com.br',
      },
    });

    const createdResponse: EnvelopeResponse = {
      id: 'env-new',
      organization_id: 'org-1',
      signature_mode: 'NATIVE_ADVANCED',
      document_type: 'LEASE_CONTRACT',
      lease_id: 'lease-1',
      title: 'Contrato Kitnet 01',
      status: 'PENDING',
      original_sha256: 'a'.repeat(64),
      original_size_bytes: 10000,
      tsa_status: 'NONE',
      sealing_attempts: 0,
      expires_at: '2026-12-23T15:00:00Z',
      consent_version: 'v1',
      consent_text: 'Termo legal.',
      signers: [
        {
          id: 'sig-tenant',
          role: 'TENANT',
          full_name: 'Maria Oliveira',
          cpf_masked: '***.444.777-**',
          phone_masked: '+55 ** *****-7777',
          status: 'PENDING',
          public_sign_url: 'https://app.kitmanager.com.br/sign/one-time-token-xyz',
          created_at: '2026-12-08T15:00:00Z',
        },
      ],
      created_at: '2026-12-08T15:00:00Z',
      updated_at: '2026-12-08T15:00:00Z',
    };

    postReq.flush(createdResponse, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    expect(createdSpy).toHaveBeenCalledWith(createdResponse);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('exibidos apenas uma vez');
    expect(text).toContain('https://app.kitmanager.com.br/sign/one-time-token-xyz');
    expect(text).toContain('Copiar link');
    expect(text).toContain('Ir para Detalhes do Envelope');
  });

  it('omits empty optional email strings and blocks duplicate CPFs across landlord, tenant, and additional signers', () => {
    const fixture = TestBed.createComponent(CreateEnvelopeModalComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('initialDocumentType', 'INSPECTION_REPORT');
    fixture.componentRef.setInput('initialLeaseId', 'lease-1');
    fixture.componentRef.setInput('initialAttachmentId', 'att-pdf-in');
    fixture.detectChanges();
    flushCatalog();
    httpTesting.expectOne('/api/v1/units/unit-1/attachments').flush({ data: SAMPLE_ATTACHMENTS });
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      form: CreateEnvelopeModalComponent['form'];
      additionalSignersArray: CreateEnvelopeModalComponent['additionalSignersArray'];
      hasDuplicateCpfs: () => boolean;
      addAdditionalSigner: () => void;
      submit: () => void;
    };

    // Duplicate CPF with tenant (11144477735) must block submission
    cmp.form.controls.landlord_signer.patchValue({
      full_name: 'Ana Locadora',
      cpf: '111.444.777-35',
      phone: '(11) 98765-4321',
      email: '   ',
    });
    expect(cmp.hasDuplicateCpfs()).toBe(true);
    cmp.submit();
    expect(httpTesting.match('/api/v1/signatures').length).toBe(0);

    // Fix landlord CPF to unique valid CPF, add witness with blank email -> email omitted in payload
    cmp.form.controls.landlord_signer.patchValue({
      cpf: '529.982.247-25',
      email: '   ',
    });
    cmp.addAdditionalSigner();
    cmp.additionalSignersArray.at(0).patchValue({
      role: 'WITNESS',
      full_name: 'Jo',
      cpf: '987.654.321-00',
      phone: '(11) 91234-5678',
      email: '  ',
    });
    // Use valid mod-11 CPF for witness (39053344705)
    cmp.additionalSignersArray.at(0).patchValue({ cpf: '390.533.447-05' });
    expect(cmp.hasDuplicateCpfs()).toBe(false);

    cmp.submit();

    const postReq = httpTesting.expectOne('/api/v1/signatures');
    const body = postReq.request.body as Record<string, unknown>;
    expect(body).toEqual({
      document_type: 'INSPECTION_REPORT',
      lease_id: 'lease-1',
      attachment_id: 'att-pdf-in',
      expires_in_days: 15,
      landlord_signer: {
        full_name: 'Ana Locadora',
        cpf: '52998224725',
        phone: '11987654321',
      },
      additional_signers: [
        {
          role: 'WITNESS',
          full_name: 'Jo',
          cpf: '39053344705',
          phone: '11912345678',
        },
      ],
    });
    expect('readjustment_id' in body).toBe(false);
    expect('email' in (body['landlord_signer'] as Record<string, unknown>)).toBe(false);
    expect('email' in ((body['additional_signers'] as Record<string, unknown>[])[0] ?? {})).toBe(
      false,
    );
    postReq.flush({ id: 'env-insp', title: 'Laudo', expires_at: '2026-12-23T15:00:00Z' });
  });

  it('disables already-signed lease options and blocks submitting duplicate contract envelopes', () => {
    const completedEnv: EnvelopeResponse = {
      id: 'env-done',
      organization_id: 'org-1',
      signature_mode: 'NATIVE_ADVANCED',
      document_type: 'LEASE_CONTRACT',
      lease_id: 'lease-1',
      title: 'Contrato Kitnet 01',
      status: 'COMPLETED',
      original_sha256: 'a'.repeat(64),
      original_size_bytes: 12000,
      final_sha256: 'b'.repeat(64),
      tsa_status: 'STAMPED',
      sealing_attempts: 1,
      consent_version: 'v1',
      consent_text: 'Concordo com a assinatura eletrônica.',
      expires_at: '2026-12-23T15:00:00Z',
      created_at: '2026-12-08T15:00:00Z',
      updated_at: '2026-12-08T16:00:00Z',
    };

    const fixture = TestBed.createComponent(CreateEnvelopeModalComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('initialDocumentType', 'LEASE_CONTRACT');
    fixture.componentRef.setInput('initialLeaseId', 'lease-1');
    fixture.detectChanges();
    flushCatalog([completedEnv]);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      leaseOptions: () => Array<{ label: string; value: string; disabled?: boolean }>;
      selectedBlockingEnvelope: () => EnvelopeResponse | null;
      form: CreateEnvelopeModalComponent['form'];
      submit: () => void;
    };

    expect(cmp.leaseOptions()[0]?.disabled).toBe(true);
    expect(cmp.leaseOptions()[0]?.label).toContain('Já assinado');
    expect(cmp.selectedBlockingEnvelope()?.id).toBe('env-done');

    // Fill valid landlord fields and attempt submit -> must be blocked without POSTing
    cmp.form.controls.landlord_signer.patchValue({
      full_name: 'Ana Locadora',
      cpf: '529.982.247-25',
      phone: '(11) 98765-4321',
    });
    cmp.submit();
    expect(httpTesting.match((r) => r.method === 'POST' && r.url === '/api/v1/signatures').length).toBe(0);
  });
});
