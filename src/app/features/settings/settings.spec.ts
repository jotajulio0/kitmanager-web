import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { PaymentGatewayConfigResponse } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { PaymentGatewaySettingsComponent } from './payment-gateway-settings.component';
import { TeamSettingsComponent } from './team-settings.component';

registerLocaleData(localePt, 'pt-BR');

const MOCK_ASAAS_AUTO_CONFIG: PaymentGatewayConfigResponse = {
  id: 'gw-asaas-1',
  organization_id: 'org-1',
  provider: 'ASAAS',
  environment: 'SANDBOX',
  api_key_masked: '$aact_****1234',
  oauth_connected: false,
  webhook_url: 'https://api.kitnetmanager.com.br/api/v1/webhooks/asaas/tok1234567890abcd',
  webhook_auto_configured: true,
  default_billing_type: 'UNDEFINED',
  auto_issue_on_invoice_generation: true,
  asaas_notifications_enabled: false,
  is_active: true,
  created_at: '2026-11-29T10:00:00Z',
  updated_at: '2026-11-29T10:00:00Z',
};

const MOCK_ASAAS_MANUAL_FALLBACK: PaymentGatewayConfigResponse = {
  ...MOCK_ASAAS_AUTO_CONFIG,
  webhook_secret: 'whsec_one_time_secret_xyz',
  webhook_auto_configured: false,
};

const MOCK_MP_CONNECTED_CONFIG: PaymentGatewayConfigResponse = {
  id: 'gw-mp-1',
  organization_id: 'org-1',
  provider: 'MERCADO_PAGO',
  environment: 'PRODUCTION',
  api_key_masked: 'APP_USR-****7890',
  external_account_id: '987654321',
  token_expires_at: '2027-01-15T10:00:00Z',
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

describe('Admin Settings (Team & Multi-Provider Payment Gateway)', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;
  let confirmationService: ConfirmationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamSettingsComponent, PaymentGatewaySettingsComponent],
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
    confirmationService = TestBed.inject(ConfirmationService);
    sessionStorage.clear();
  });

  afterEach(() => {
    httpTesting.verify();
    sessionStorage.clear();
  });

  function flushGatewayLoads(
    mp: PaymentGatewayConfigResponse | null,
    asaas: PaymentGatewayConfigResponse | null,
  ): void {
    const mpReq = httpTesting.expectOne(
      (r) =>
        r.url === '/api/v1/settings/payment-gateway' && r.params.get('provider') === 'MERCADO_PAGO',
    );
    if (mp) {
      mpReq.flush(mp);
    } else {
      mpReq.flush({ title: 'Not Found', status: 404 }, { status: 404, statusText: 'Not Found' });
    }

    const asaasReq = httpTesting.expectOne(
      (r) => r.url === '/api/v1/settings/payment-gateway' && r.params.get('provider') === 'ASAAS',
    );
    if (asaas) {
      asaasReq.flush(asaas);
    } else {
      asaasReq.flush({ title: 'Not Found', status: 404 }, { status: 404, statusText: 'Not Found' });
    }
  }

  it('prevents an ADMIN from deactivating their own account in TeamSettingsComponent', () => {
    authStore.login({ email: 'admin@kitnets.com', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'tok',
      token_type: 'Bearer',
      expires_at: '2026-11-29T23:00:00Z',
      user: {
        id: 'admin-self',
        organization_id: 'org-1',
        name: 'Ana Admin',
        email: 'admin@kitnets.com',
        role: 'ADMIN',
      },
    });

    const fixture = TestBed.createComponent(TeamSettingsComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/organization/users')
      .flush({
        data: [
          {
            id: 'admin-self',
            organization_id: 'org-1',
            name: 'Ana Admin',
            email: 'admin@kitnets.com',
            role: 'ADMIN',
            is_active: true,
            created_at: '2026-10-01T10:00:00Z',
            updated_at: '2026-10-01T10:00:00Z',
          },
          {
            id: 'mgr-2',
            organization_id: 'org-1',
            name: 'Bruno Gerente',
            email: 'bruno@kitnets.com',
            role: 'MANAGER',
            is_active: true,
            created_at: '2026-10-02T10:00:00Z',
            updated_at: '2026-10-02T10:00:00Z',
          },
        ],
        limit: 100,
        offset: 0,
      });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Sua conta');
    expect(text).toContain('Bruno Gerente');
    const deactivateButtons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).filter((btn) => btn.textContent?.includes('Desativar'));
    expect(deactivateButtons.length).toBe(1);
  });

  it('displays translated Portuguese error when adding a team member with an existing email', () => {
    const fixture = TestBed.createComponent(TeamSettingsComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/organization/users')
      .flush({
        data: [],
        limit: 100,
        offset: 0,
      });
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      openInviteDialog(): void;
      form: { patchValue(v: Record<string, unknown>): void };
      onSubmit(): void;
      serverError(): { title: string; detail: string } | null;
    };

    cmp.openInviteDialog();
    cmp.form.patchValue({
      name: 'Teste',
      email: 'existente@empresa.com.br',
      role: 'MANAGER',
      password: 'Password123',
    });
    cmp.onSubmit();

    const postReq = httpTesting.expectOne('/api/v1/organization/users');
    expect(postReq.request.method).toBe('POST');
    postReq.flush(
      {
        title: 'Conflict',
        status: 409,
        detail: 'a user with this email address is already registered',
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();

    expect(cmp.serverError()?.title).toBe('Conflito de dados');
    expect(cmp.serverError()?.detail).toBe('Já existe um usuário cadastrado com este e-mail.');
  });

  it('renders Mercado Pago disconnected onboarding by default, disallows UNDEFINED, and validates authorize_url host before redirect', () => {
    const fixture = TestBed.createComponent(PaymentGatewaySettingsComponent);
    fixture.detectChanges();
    flushGatewayLoads(null, null);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      mercadoPagoBillingOptions: { label: string; value: string }[];
      startMercadoPagoConnect(): void;
      redirectToExternalUrl(url: string): void;
      mpError(): { title: string; detail: string } | null;
    };

    expect(cmp.mercadoPagoBillingOptions.map((o) => o.value)).toEqual(['PIX', 'BOLETO']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Conectar com Mercado Pago',
    );

    const redirectSpy = vi.spyOn(cmp, 'redirectToExternalUrl').mockImplementation(() => undefined);

    // First test: untrusted host is blocked
    cmp.startMercadoPagoConnect();
    httpTesting
      .expectOne('/api/v1/settings/payment-gateway/mercadopago/authorize')
      .flush({
        authorize_url: 'https://evil.example.com/phish',
        expires_at: '2026-12-05T23:00:00Z',
      });
    fixture.detectChanges();

    expect(redirectSpy).not.toHaveBeenCalled();
    expect(cmp.mpError()?.title).toBe('URL de autorização inválida');

    // Second test: official Mercado Pago host redirects cleanly
    cmp.startMercadoPagoConnect();
    httpTesting.expectOne('/api/v1/settings/payment-gateway/mercadopago/authorize').flush({
      authorize_url: 'https://auth.mercadopago.com.br/authorization?client_id=123&state=abc',
      expires_at: '2026-12-05T23:00:00Z',
    });

    expect(redirectSpy).toHaveBeenCalledWith(
      'https://auth.mercadopago.com.br/authorization?client_id=123&state=abc',
    );
  });

  it('shows Mercado Pago connected metadata and requires switch confirmation before activating Asaas', () => {
    const fixture = TestBed.createComponent(PaymentGatewaySettingsComponent);
    fixture.detectChanges();
    flushGatewayLoads(MOCK_MP_CONNECTED_CONFIG, null);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Conectado');
    expect(text).toContain('987654321');
    expect(text).toContain('Webhook configurado automaticamente');

    const confirmSpy = vi.spyOn(confirmationService, 'confirm').mockImplementation((opts) => {
      opts.accept?.();
      return confirmationService;
    });

    const cmp = fixture.componentInstance as unknown as {
      selectProvider(p: 'ASAAS' | 'MERCADO_PAGO'): void;
      asaasForm: { patchValue(v: Record<string, unknown>): void };
      onSubmitAsaas(): void;
      mercadoPagoConfig(): PaymentGatewayConfigResponse | null;
      asaasConfig(): PaymentGatewayConfigResponse | null;
    };

    cmp.selectProvider('ASAAS');
    cmp.asaasForm.patchValue({ api_key: '$aact_YTU5YTE0M2M2N2I4MTliNzk0YTI5N2U5MzdjNWZmNDQ6OjAw' });
    cmp.onSubmitAsaas();

    expect(confirmSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        header: 'Trocar gateway de pagamento ativo',
      }),
    );

    const putReq = httpTesting.expectOne('/api/v1/settings/payment-gateway');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(
      expect.objectContaining({ provider: 'ASAAS', is_active: true }),
    );
    putReq.flush(MOCK_ASAAS_AUTO_CONFIG);
    fixture.detectChanges();

    expect(cmp.asaasConfig()?.is_active).toBe(true);
    expect(cmp.mercadoPagoConfig()?.is_active).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Webhook configurado automaticamente no Asaas',
    );
  });

  it('reveals one-time webhook_secret only on Asaas manual fallback and clears it on destroy', () => {
    const fixture = TestBed.createComponent(PaymentGatewaySettingsComponent);
    fixture.detectChanges();
    flushGatewayLoads(null, null);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      selectProvider(p: 'ASAAS' | 'MERCADO_PAGO'): void;
      asaasForm: { patchValue(v: Record<string, unknown>): void };
      onSubmitAsaas(): void;
      revealedWebhookSecret(): string | null;
    };

    cmp.selectProvider('ASAAS');
    cmp.asaasForm.patchValue({ api_key: '$aact_YTU5YTE0M2M2N2I4MTliNzk0YTI5N2U5MzdjNWZmNDQ6OjAw' });
    cmp.onSubmitAsaas();

    const putReq = httpTesting.expectOne('/api/v1/settings/payment-gateway');
    putReq.flush(MOCK_ASAAS_MANUAL_FALLBACK);
    fixture.detectChanges();

    expect(cmp.revealedWebhookSecret()).toBe('whsec_one_time_secret_xyz');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('whsec_one_time_secret_xyz');
    expect(text).toContain('Este segredo é exibido apenas uma vez');
    expect(text).toContain('Tentar configurar webhook automaticamente');

    fixture.destroy();
    expect(cmp.revealedWebhookSecret()).toBeNull();
  });
});
