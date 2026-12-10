import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import {
  InvoiceChargeResponse,
  InvoiceResponse,
  PaymentGatewayConfigResponse,
  TenantResponse,
  UserRole,
} from '../../../core/api/api-types';
import { AuthStore } from '../../../core/auth/auth.store';
import { InvoicesPageComponent } from './invoices-page.component';

registerLocaleData(localePt, 'pt-BR');

const SAMPLE_TENANT: TenantResponse = {
  id: 'ten-1',
  organization_id: 'org-1',
  full_name: 'Maria Oliveira',
  cpf: '52998224725',
  document_type: 'CPF',
  rg: null,
  phone: '11987654321',
  email: 'maria@email.com',
  emergency_contact_name: null,
  emergency_contact_phone: null,
  profession: null,
  monthly_income_cents: 450000,
  whatsapp_notifications_enabled: true,
  whatsapp_opt_in_at: null,
  anonymized_at: null,
  created_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-01T10:00:00Z',
};

const SAMPLE_INVOICE: InvoiceResponse = {
  id: 'inv-1',
  organization_id: 'org-1',
  lease_id: 'lease-1',
  unit_id: 'unit-1',
  tenant_id: 'ten-1',
  reference_month: '2026-12-01',
  due_date: '2026-12-10',
  total_amount_cents: 125000,
  fine_cents: 0,
  interest_cents: 0,
  total_due_cents: 125000,
  paid_amount_cents: 0,
  status: 'PENDING',
  charge_kind: 'MONTHLY',
  items: [
    {
      id: 'it-1',
      invoice_id: 'inv-1',
      item_type: 'RENT',
      description: 'Aluguel',
      amount_cents: 125000,
    },
  ],
  created_at: '2026-12-01T08:00:00Z',
  updated_at: '2026-12-01T08:00:00Z',
};

const SAMPLE_MP_CHARGE: InvoiceChargeResponse = {
  id: 'chg-mp-1',
  organization_id: 'org-1',
  invoice_id: 'inv-1',
  provider: 'MERCADO_PAGO',
  environment: 'PRODUCTION',
  external_charge_id: 'mp_998877',
  billing_type: 'PIX',
  status: 'PENDING',
  amount_cents: 125000,
  net_value_cents: 123750,
  gateway_fee_cents: 1250,
  due_date: '2026-12-10',
  invoice_url: 'https://www.mercadopago.com.br/payments/mp_998877/ticket',
  bank_slip_url: 'https://www.mercadopago.com.br/payments/mp_998877/boleto.pdf',
  bar_code: '23793.38128 60000.000003 00000.000400 1 84340000125000',
  pix_qr_code_payload: '00020126580014br.gov.bcb.pix.mp-test',
  pix_qr_code_image_base64: 'iVBORw0KGgoAAAANSUhEUg==',
  pix_expires_at: '2026-12-11T23:59:59Z',
  last_synced_at: '2026-12-05T10:00:00Z',
  created_at: '2026-12-05T10:00:00Z',
  updated_at: '2026-12-05T10:00:00Z',
};

const MP_GATEWAY_CFG: PaymentGatewayConfigResponse = {
  id: 'gw-mp-1',
  organization_id: 'org-1',
  provider: 'MERCADO_PAGO',
  environment: 'PRODUCTION',
  api_key_masked: 'APP_USR-****7890',
  external_account_id: '987654321',
  oauth_connected: true,
  webhook_url: 'https://api.kitnetmanager.com.br/api/v1/webhooks/mercadopago',
  webhook_auto_configured: true,
  default_billing_type: 'PIX',
  auto_issue_on_invoice_generation: false,
  asaas_notifications_enabled: false,
  is_active: true,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

describe('InvoicesPageComponent (Multi-Provider Charges & RBAC)', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;
  let messageService: MessageService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InvoicesPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        ConfirmationService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);
    messageService = TestBed.inject(MessageService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function loginAs(role: UserRole): void {
    authStore.login({ email: 'staff@kitnets.com', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'tok',
      token_type: 'Bearer',
      expires_at: '2026-12-10T23:00:00Z',
      user: {
        id: 'u-1',
        organization_id: 'org-1',
        name: 'Staff',
        email: 'staff@kitnets.com',
        role,
      },
    });
  }

  function flushInitialList(tenants: TenantResponse[] = [SAMPLE_TENANT]): void {
    httpTesting
      .expectOne((r) => r.url === '/api/v1/invoices')
      .flush({ data: [SAMPLE_INVOICE], limit: 100, offset: 0 });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/units')
      .flush({ data: [{ id: 'unit-1', identifier: 'Kitnet 01' }], limit: 100, offset: 0 });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/tenants')
      .flush({ data: tenants, limit: 100, offset: 0 });
  }

  it('hides UNDEFINED option for ADMIN when Mercado Pago is active, emits WhatsApp auto-delivery toast on 201, and copies Pix safely', async () => {
    loginAs('ADMIN');
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    const toastSpy = vi.spyOn(messageService, 'add');

    const fixture = TestBed.createComponent(InvoicesPageComponent);
    fixture.detectChanges();

    flushInitialList();
    httpTesting.expectOne('/api/v1/settings/payment-gateway').flush(MP_GATEWAY_CFG);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      billingTypeOptions(): { label: string; value: string }[];
      openInvoiceDrawer(inv: InvoiceResponse): void;
      issueCharge(): void;
      copyText(val: string | undefined, label: string): void;
      pixImageSrc(): string | null;
      safeBankSlipUrl(): string | null;
      safeInvoiceUrl(): string | null;
    };

    expect(cmp.billingTypeOptions().map((o) => o.value)).toEqual(['PIX', 'BOLETO']);

    cmp.openInvoiceDrawer(SAMPLE_INVOICE);
    httpTesting.expectOne('/api/v1/invoices/inv-1').flush(SAMPLE_INVOICE);
    httpTesting
      .expectOne('/api/v1/invoices/inv-1/charge')
      .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    cmp.issueCharge();
    const postReq = httpTesting.expectOne('/api/v1/invoices/inv-1/charge');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({ billing_type: 'PIX' });
    postReq.flush(SAMPLE_MP_CHARGE, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'success',
        summary: 'Cobrança Mercado Pago emitida',
        detail: expect.stringContaining('WhatsApp'),
      }),
    );
    expect(cmp.pixImageSrc()).toBe('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');
    expect(cmp.safeBankSlipUrl()).toBe(SAMPLE_MP_CHARGE.bank_slip_url);
    expect(cmp.safeInvoiceUrl()).toBe(SAMPLE_MP_CHARGE.invoice_url);

    cmp.copyText(SAMPLE_MP_CHARGE.pix_qr_code_payload, 'Código Pix');
    await Promise.resolve();
    expect(writeTextMock).toHaveBeenCalledWith(SAMPLE_MP_CHARGE.pix_qr_code_payload);
  });

  it('never calls GET /settings/payment-gateway for MANAGER and maps missing-email 422 cleanly', () => {
    loginAs('MANAGER');
    const fixture = TestBed.createComponent(InvoicesPageComponent);
    fixture.detectChanges();

    flushInitialList([{ ...SAMPLE_TENANT, email: null }]);
    httpTesting.expectNone('/api/v1/settings/payment-gateway');
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      openInvoiceDrawer(inv: InvoiceResponse): void;
      issueCharge(): void;
      isSelectedTenantMissingEmail(): boolean;
      chargeError(): { kind: string; detail: string } | null;
    };

    cmp.openInvoiceDrawer(SAMPLE_INVOICE);
    httpTesting.expectOne('/api/v1/invoices/inv-1').flush(SAMPLE_INVOICE);
    httpTesting
      .expectOne('/api/v1/invoices/inv-1/charge')
      .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(cmp.isSelectedTenantMissingEmail()).toBe(true);

    cmp.issueCharge();
    httpTesting
      .expectOne('/api/v1/invoices/inv-1/charge')
      .flush(
        { status: 422, detail: 'Tenant email is required for Mercado Pago charges' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    fixture.detectChanges();

    expect(cmp.chargeError()?.kind).toBe('missing_email');
    expect(cmp.chargeError()?.detail).toBe(
      'É obrigatório cadastrar um e-mail válido para o inquilino antes de emitir cobranças via Mercado Pago.',
    );
  });

  it('rejects unsafe javascript:/http: charge links and invalid Pix QR base64', () => {
    loginAs('VIEWER');
    const fixture = TestBed.createComponent(InvoicesPageComponent);
    fixture.detectChanges();

    flushInitialList();
    httpTesting.expectNone('/api/v1/settings/payment-gateway');
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      openInvoiceDrawer(inv: InvoiceResponse): void;
      pixImageSrc(): string | null;
      safeBankSlipUrl(): string | null;
      safeInvoiceUrl(): string | null;
    };

    cmp.openInvoiceDrawer(SAMPLE_INVOICE);
    httpTesting.expectOne('/api/v1/invoices/inv-1').flush(SAMPLE_INVOICE);
    httpTesting.expectOne('/api/v1/invoices/inv-1/charge').flush({
      ...SAMPLE_MP_CHARGE,
      invoice_url: 'javascript:alert(1)',
      bank_slip_url: 'http://insecure.example.com/boleto.pdf',
      pix_qr_code_image_base64: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    });
    fixture.detectChanges();

    expect(cmp.safeInvoiceUrl()).toBeNull();
    expect(cmp.safeBankSlipUrl()).toBeNull();
    expect(cmp.pixImageSrc()).toBeNull();
  });
});
