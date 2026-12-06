import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { PortalChargeDetail, PortalInvoiceResponse } from '../../../core/api/api-types';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { PortalInvoiceDrawerComponent } from './portal-invoice-drawer.component';
import { PortalInvoicesComponent } from './portal-invoices.component';

registerLocaleData(localePt, 'pt-BR');

const SAMPLE_CHARGE: PortalChargeDetail = {
  id: 'chg-1',
  invoice_id: 'inv-1',
  billing_type: 'PIX',
  status: 'PENDING',
  amount_cents: 138000,
  due_date: '2026-12-10',
  invoice_url: 'https://sandbox.asaas.com/i/pay_123',
  bank_slip_url: 'https://sandbox.asaas.com/b/pdf/pay_123',
  bar_code: '23793.38128 60000.000003 00000.000400 1 84340000138000',
  pix_qr_code_payload: '00020126580014br.gov.bcb.pix.portal-copy',
  pix_qr_code_image_base64: 'iVBORw0KGgoAAAANSUhEUg==',
  pix_expires_at: '2026-12-10T23:59:59Z',
};

const PENDING_INVOICE_NO_CHARGE: PortalInvoiceResponse = {
  id: 'inv-1',
  lease_id: 'lease-1',
  unit_id: 'unit-1',
  unit_identifier: 'Apto 204',
  property_name: 'Residencial Flores',
  reference_month: '2026-12-01',
  due_date: '2026-12-10',
  total_amount_cents: 135000,
  fine_cents: 2700,
  interest_cents: 300,
  total_due_cents: 138000,
  paid_amount_cents: 0,
  status: 'OVERDUE',
  items: [
    { id: 'it-1', item_type: 'RENT', description: 'Aluguel mensal', amount_cents: 120000 },
    { id: 'it-2', item_type: 'CONDO', description: 'Condomínio', amount_cents: 15000 },
  ],
  created_at: '2026-12-01T08:00:00Z',
};

const PAID_INVOICE: PortalInvoiceResponse = {
  ...PENDING_INVOICE_NO_CHARGE,
  id: 'inv-paid',
  status: 'PAID',
  fine_cents: 0,
  interest_cents: 0,
  total_due_cents: 135000,
  paid_amount_cents: 135000,
  paid_at: '2026-11-08T14:30:00Z',
  payment_method: 'PIX',
};

@Component({
  imports: [PortalInvoiceDrawerComponent],
  template: `
    <km-portal-invoice-drawer
      [visible]="drawerVisible()"
      [invoiceId]="selectedInvoice()?.id ?? null"
      [initialInvoice]="selectedInvoice()"
      (visibleChange)="drawerVisible.set($event)"
      (invoiceUpdated)="onInvoiceUpdated($event)"
    />
  `,
})
class PortalDrawerParentHostComponent {
  readonly drawerVisible = signal(false);
  readonly selectedInvoice = signal<PortalInvoiceResponse | null>(null);

  onInvoiceUpdated(updated: PortalInvoiceResponse): void {
    this.selectedInvoice.set(updated);
  }
}

describe('PortalInvoiceDrawerComponent', () => {
  let httpTesting: HttpTestingController;
  let portalAuthStore: PortalAuthStore;
  let messageService: MessageService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalInvoiceDrawerComponent],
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
    messageService = TestBed.inject(MessageService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function seedPortalProfile(orgName: string): void {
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
    portalAuthStore.loadProfile().subscribe();
    httpTesting.expectOne('/api/v1/portal/me').flush({
      account_id: 'acc-1',
      tenant_id: 'ten-1',
      full_name: 'Maria Oliveira',
      cpf_masked: '***.982.247-**',
      email: 'maria@portal.test',
      phone: '11987654321',
      organization_name: orgName,
      must_change_password: false,
      whatsapp_notifications_enabled: true,
    });
  }

  it('renders Pix QR Code, transparent breakdown, and copies Pix payload with confirmation toast', async () => {
    seedPortalProfile('Imobiliária Central');

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    const toastSpy = vi.spyOn(messageService, 'add');

    const fixture = TestBed.createComponent(PortalInvoiceDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('invoiceId', 'inv-1');
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/portal/invoices/inv-1').flush({
      ...PENDING_INVOICE_NO_CHARGE,
      active_charge: SAMPLE_CHARGE,
    });
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      pixQrImageSrc: () => string | null;
      copyText: (val: string | undefined, kind: 'pix' | 'barcode') => void;
      activeCharge: () => PortalChargeDetail | null;
    };

    expect(cmp.pixQrImageSrc()).toBe('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');
    expect(cmp.activeCharge()?.bar_code).toBe(SAMPLE_CHARGE.bar_code);

    cmp.copyText(SAMPLE_CHARGE.pix_qr_code_payload, 'pix');
    await Promise.resolve();

    expect(writeTextMock).toHaveBeenCalledWith(SAMPLE_CHARGE.pix_qr_code_payload);
    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success', summary: 'Código Pix copiado' }),
    );
  });

  it('triggers 2nd copy issuance when no active charge exists and updates activeCharge', () => {
    seedPortalProfile('Imobiliária Central');

    const fixture = TestBed.createComponent(PortalInvoiceDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('invoiceId', 'inv-1');
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/portal/invoices/inv-1').flush(PENDING_INVOICE_NO_CHARGE);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      issueCharge: () => void;
      activeCharge: () => PortalChargeDetail | null;
    };
    expect(cmp.activeCharge()).toBeNull();

    cmp.issueCharge();
    const postReq = httpTesting.expectOne('/api/v1/portal/invoices/inv-1/charge');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({ billing_type: 'PIX' });
    postReq.flush(SAMPLE_CHARGE, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    expect(cmp.activeCharge()?.id).toBe('chg-1');
  });

  it('handles 422 gracefully when landlord has not enabled online payments', () => {
    seedPortalProfile('Residencial Aurora');

    const fixture = TestBed.createComponent(PortalInvoiceDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('invoiceId', 'inv-1');
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/portal/invoices/inv-1').flush(PENDING_INVOICE_NO_CHARGE);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      issueCharge: () => void;
      onlinePaymentDisabled: () => boolean;
      organizationName: () => string;
    };

    cmp.issueCharge();
    httpTesting
      .expectOne('/api/v1/portal/invoices/inv-1/charge')
      .flush(
        { status: 422, detail: 'O pagamento online via Pix/Boleto não está habilitado.' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    fixture.detectChanges();

    expect(cmp.onlinePaymentDisabled()).toBe(true);
    expect(cmp.organizationName()).toBe('Residencial Aurora');
  });

  it('maps portal 422 missing-email and 429 rate-limit cleanly without hiding 2ª via behind onlinePaymentDisabled', () => {
    seedPortalProfile('Residencial Aurora');
    const toastSpy = vi.spyOn(messageService, 'add');

    const fixture = TestBed.createComponent(PortalInvoiceDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('invoiceId', 'inv-1');
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/portal/invoices/inv-1').flush(PENDING_INVOICE_NO_CHARGE);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      issueCharge: () => void;
      onlinePaymentDisabled: () => boolean;
      chargeError: () => { kind: string; detail: string } | null;
    };

    cmp.issueCharge();
    httpTesting
      .expectOne('/api/v1/portal/invoices/inv-1/charge')
      .flush(
        { status: 422, detail: 'Tenant email is required' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    fixture.detectChanges();

    expect(cmp.onlinePaymentDisabled()).toBe(false);
    expect(cmp.chargeError()?.kind).toBe('missing_email');
    expect(cmp.chargeError()?.detail).toBe(
      'É necessário ter um e-mail válido cadastrado para emitir cobranças online. Entre em contato com o locador.',
    );

    cmp.issueCharge();
    httpTesting
      .expectOne('/api/v1/portal/invoices/inv-1/charge')
      .flush(
        { status: 429, detail: 'Rate limit exceeded' },
        { status: 429, statusText: 'Too Many Requests' },
      );
    fixture.detectChanges();

    expect(cmp.chargeError()?.kind).toBe('rate_limited');
    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'warn',
        detail:
          'Você atingiu o limite de solicitações de 2ª via. Aguarde um instante e tente novamente.',
      }),
    );
  });

  it('flags expired Pix / outdated overdue charge for Smart 2ª Via reissue and rejects unsafe external URLs', () => {
    seedPortalProfile('Imobiliária Central');

    const fixture = TestBed.createComponent(PortalInvoiceDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('invoiceId', 'inv-1');
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/portal/invoices/inv-1').flush({
      ...PENDING_INVOICE_NO_CHARGE,
      active_charge: {
        ...SAMPLE_CHARGE,
        amount_cents: 135000,
        pix_expires_at: '2020-01-01T00:00:00Z',
        invoice_url: 'javascript:alert(1)',
        bank_slip_url: 'http://insecure.example.com/slip.pdf',
      },
    });
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      needsSmartReissue: () => boolean;
      safeInvoiceUrl: () => string | null;
      safeBankSlipUrl: () => string | null;
    };

    expect(cmp.needsSmartReissue()).toBe(true);
    expect(cmp.safeInvoiceUrl()).toBeNull();
    expect(cmp.safeBankSlipUrl()).toBeNull();
  });

  it('downloads receipt PDF blob and revokes object URL for PAID invoices', () => {
    seedPortalProfile('Residencial Aurora');

    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:receipt-1');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    const fixture = TestBed.createComponent(PortalInvoiceDrawerComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('invoiceId', 'inv-paid');
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/portal/invoices/inv-paid').flush(PAID_INVOICE);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      downloadReceipt: () => void;
    };
    cmp.downloadReceipt();

    const pdfReq = httpTesting.expectOne('/api/v1/portal/invoices/inv-paid/receipt-pdf');
    expect(pdfReq.request.responseType).toBe('blob');
    pdfReq.flush(new Blob(['%PDF-1.4 receipt'], { type: 'application/pdf' }));

    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:receipt-1');
  });

  it('fetches GET /api/v1/portal/invoices/{id} strictly once when parent updates initialInvoice on invoiceUpdated', async () => {
    seedPortalProfile('Residencial Aurora');

    const fixture = TestBed.createComponent(PortalDrawerParentHostComponent);
    fixture.componentInstance.selectedInvoice.set(PAID_INVOICE);
    fixture.componentInstance.drawerVisible.set(true);
    fixture.detectChanges();

    // Must issue strictly one GET request even when the response emits a new object reference
    // back to the parent's `selectedInvoice` signal bound to `[initialInvoice]`.
    const req = httpTesting.expectOne('/api/v1/portal/invoices/inv-paid');
    expect(req.request.method).toBe('GET');
    req.flush({ ...PAID_INVOICE, payment_method: 'PIX' });

    // Run multiple change-detection & microtask cycles to prove no loop re-triggers.
    for (let i = 0; i < 5; i++) {
      fixture.detectChanges();
      await Promise.resolve();
    }

    httpTesting.expectNone('/api/v1/portal/invoices/inv-paid');
    expect(fixture.componentInstance.selectedInvoice()?.id).toBe('inv-paid');
  });

  it('opens PAID invoice details from PortalInvoicesComponent with strictly one GET request', async () => {
    seedPortalProfile('Residencial Aurora');

    const fixture = TestBed.createComponent(PortalInvoicesComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/portal/invoices')
      .flush({ data: [PAID_INVOICE], limit: 100, offset: 0 });
    fixture.detectChanges();

    const page = fixture.componentInstance as unknown as {
      openInvoiceDrawer: (inv: PortalInvoiceResponse) => void;
    };
    page.openInvoiceDrawer(PAID_INVOICE);
    fixture.detectChanges();

    const detailReq = httpTesting.expectOne('/api/v1/portal/invoices/inv-paid');
    detailReq.flush({ ...PAID_INVOICE });

    for (let i = 0; i < 5; i++) {
      fixture.detectChanges();
      await Promise.resolve();
    }

    httpTesting.expectNone('/api/v1/portal/invoices/inv-paid');
  });

  it('cancels in-flight GET request when drawer closes or switches to another invoice', () => {
    seedPortalProfile('Residencial Aurora');

    const fixture = TestBed.createComponent(PortalDrawerParentHostComponent);
    fixture.componentInstance.selectedInvoice.set(PENDING_INVOICE_NO_CHARGE);
    fixture.componentInstance.drawerVisible.set(true);
    fixture.detectChanges();

    const firstReq = httpTesting.expectOne('/api/v1/portal/invoices/inv-1');
    expect(firstReq.cancelled).toBe(false);

    // Switch invoice while first request is still in-flight
    fixture.componentInstance.selectedInvoice.set(PAID_INVOICE);
    fixture.detectChanges();

    expect(firstReq.cancelled).toBe(true);
    const secondReq = httpTesting.expectOne('/api/v1/portal/invoices/inv-paid');
    expect(secondReq.cancelled).toBe(false);

    // Close drawer while second request is still in-flight
    fixture.componentInstance.drawerVisible.set(false);
    fixture.detectChanges();

    expect(secondReq.cancelled).toBe(true);
  });
});
