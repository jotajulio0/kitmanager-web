import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { PortalSummaryResponse } from '../../../core/api/api-types';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { PortalHomeComponent } from './portal-home.component';

registerLocaleData(localePt, 'pt-BR');

const OVERDUE_SUMMARY: PortalSummaryResponse = {
  active_lease: {
    id: 'lease-1',
    unit_id: 'unit-1',
    unit_identifier: 'Apto 204',
    area_sqm: 38,
    is_furnished: true,
    property_id: 'prop-1',
    property_name: 'Residencial Flores',
    property_street: 'Rua das Flores',
    property_number: '45',
    property_neighborhood: 'Centro',
    property_city: 'Campinas',
    property_state: 'SP',
    property_zip_code: '13010-000',
    start_date: '2026-01-01',
    end_date: '2027-01-01',
    due_day: 10,
    rent_amount_cents: 120000,
    condo_fee_cents: 15000,
    total_monthly_cents: 135000,
    readjustment_index: 'IPCA',
    guarantee_type: 'DEPOSIT',
    deposit_amount_cents: 120000,
    status: 'ACTIVE',
    created_at: '2026-01-01T10:00:00Z',
  },
  next_invoice: {
    id: 'inv-overdue',
    lease_id: 'lease-1',
    unit_id: 'unit-1',
    unit_identifier: 'Apto 204',
    property_name: 'Residencial Flores',
    reference_month: '2026-11-01',
    due_date: '2026-11-10',
    total_amount_cents: 135000,
    fine_cents: 2700,
    interest_cents: 450,
    total_due_cents: 138150,
    paid_amount_cents: 0,
    status: 'OVERDUE',
    items: [{ id: 'i1', item_type: 'RENT', description: 'Aluguel', amount_cents: 135000 }],
    created_at: '2026-11-01T08:00:00Z',
  },
  unpaid_invoices_count: 1,
  open_tickets_count: 2,
};

describe('PortalHomeComponent', () => {
  let httpTesting: HttpTestingController;
  let portalAuthStore: PortalAuthStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalHomeComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    portalAuthStore = TestBed.inject(PortalAuthStore);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function seedSession(): void {
    portalAuthStore.login({ email: 'maria@portal.test', password: 'StrongPassword1' }).subscribe();
    httpTesting.expectOne('/api/v1/portal/auth/login').flush({
      access_token: 'portal-tok',
      token_type: 'Bearer',
      expires_at: '2026-12-01T15:00:00Z',
      must_change_password: false,
      account: {
        id: 'acc-1',
        organization_id: 'org-1',
        tenant_id: 'ten-1',
        tenant_name: 'Maria Oliveira',
        email: 'maria@portal.test',
        must_change_password: false,
      },
    });
  }

  it('renders greeting, overdue hero banner, and summary cards with BRL integer-cent formatting', () => {
    seedSession();

    const fixture = TestBed.createComponent(PortalHomeComponent);
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/portal/summary').flush(OVERDUE_SUMMARY);
    httpTesting
      .expectOne((r) => r.url === '/api/v1/portal/invoices' && r.params.get('status') === 'PAID')
      .flush({ data: [], limit: 100, offset: 0 });
    httpTesting
      .expectOne(
        (r) => r.url === '/api/v1/portal/signatures' && r.params.get('status') === 'PENDING',
      )
      .flush({
        data: [
          {
            id: 'env-pending-1',
            signature_mode: 'NATIVE_ADVANCED',
            document_type: 'LEASE_CONTRACT',
            lease_id: 'lease-1',
            title: 'Contrato Apto 204',
            status: 'PENDING',
            original_sha256: 'a'.repeat(64),
            tsa_status: 'NONE',
            expires_at: '2026-12-23T15:00:00Z',
            signed_pdf_ready: false,
            consent_version: 'v1',
            consent_text: 'Termo.',
            my_signer_id: 's1',
            my_role: 'TENANT',
            my_status: 'PENDING',
            my_phone_masked: '+55 ** *****-1234',
            otp_channel: 'WHATSAPP',
            created_at: '2026-12-08T10:00:00Z',
          },
        ],
        total: 1,
        limit: 20,
        offset: 0,
      });
    httpTesting.expectOne('/api/v1/portal/me').flush({
      account_id: 'acc-1',
      tenant_id: 'ten-1',
      full_name: 'Maria Oliveira',
      cpf_masked: '***.982.247-**',
      email: 'maria@portal.test',
      phone: '11987654321',
      organization_name: 'Imobiliária Central',
      must_change_password: false,
      whatsapp_notifications_enabled: true,
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Olá, Maria');
    expect(text).toContain('Apto 204 — Residencial Flores');
    expect(text).toContain('Imobiliária Central');
    expect(text).toContain('Você possui uma fatura em atraso');
    expect(text).toContain('Pagar agora / 2ª Via');
    expect(text).toContain('1.381,50');
    expect(text).toContain('1.350,00');
    expect(text).toContain('Notificações por WhatsApp');
    expect(text).toContain('Você tem 1 documento aguardando sua assinatura');
  });

  it('renders calm all-clear banner when there are no pending or overdue invoices', () => {
    seedSession();

    const fixture = TestBed.createComponent(PortalHomeComponent);
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/portal/summary').flush({
      active_lease: OVERDUE_SUMMARY.active_lease,
      unpaid_invoices_count: 0,
      open_tickets_count: 0,
    });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/portal/invoices' && r.params.get('status') === 'PAID')
      .flush({ data: [], limit: 100, offset: 0 });
    httpTesting
      .expectOne(
        (r) => r.url === '/api/v1/portal/signatures' && r.params.get('status') === 'PENDING',
      )
      .flush({ data: [], total: 0, limit: 20, offset: 0 });
    httpTesting.expectOne('/api/v1/portal/me').flush({
      account_id: 'acc-1',
      tenant_id: 'ten-1',
      full_name: 'Maria Oliveira',
      cpf_masked: '***.982.247-**',
      email: 'maria@portal.test',
      phone: '11987654321',
      organization_name: 'Imobiliária Central',
      must_change_password: false,
      whatsapp_notifications_enabled: false,
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Tudo em dia! Nenhuma fatura pendente.');
    expect(text).not.toContain('aguardando sua assinatura');
  });
});
