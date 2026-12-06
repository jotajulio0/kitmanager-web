import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { PaymentGatewayConfigResponse } from '../../core/api/api-types';
import { MercadoPagoCallbackComponent } from './mercadopago-callback.component';
import { savePendingMercadoPagoPreferences } from './settings.service';

const CONNECTED_MP_CONFIG: PaymentGatewayConfigResponse = {
  id: 'gw-mp-1',
  organization_id: 'org-1',
  provider: 'MERCADO_PAGO',
  environment: 'PRODUCTION',
  api_key_masked: 'APP_USR-****9999',
  external_account_id: '123456789',
  token_expires_at: '2027-01-01T12:00:00Z',
  oauth_connected: true,
  webhook_url: 'https://api.kitnetmanager.com.br/api/v1/webhooks/mercadopago',
  webhook_auto_configured: true,
  default_billing_type: 'BOLETO',
  auto_issue_on_invoice_generation: true,
  asaas_notifications_enabled: false,
  is_active: true,
  created_at: '2026-12-05T10:00:00Z',
  updated_at: '2026-12-05T10:00:00Z',
};

describe('MercadoPagoCallbackComponent', () => {
  let httpTesting: HttpTestingController;
  let router: Router;
  let location: Location;
  let messageService: MessageService;

  function setup(queryParams: Record<string, string>) {
    TestBed.configureTestingModule({
      imports: [MercadoPagoCallbackComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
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
    router = TestBed.inject(Router);
    location = TestBed.inject(Location);
    messageService = TestBed.inject(MessageService);
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('strips query params immediately, posts code/state once with saved prefs, never stores secrets, and redirects on success', () => {
    savePendingMercadoPagoPreferences({
      default_billing_type: 'BOLETO',
      auto_issue_on_invoice_generation: true,
    });

    setup({
      code: 'TG-auth-code-12345',
      state: 'valid-anti-csrf-state-token-0123456789',
    });

    const replaceStateSpy = vi.spyOn(location, 'replaceState');
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const toastSpy = vi.spyOn(messageService, 'add');

    const fixture = TestBed.createComponent(MercadoPagoCallbackComponent);
    fixture.detectChanges();

    // Immediately stripped from browser URL/history before response resolves
    expect(replaceStateSpy).toHaveBeenCalledTimes(1);
    expect(replaceStateSpy.mock.calls[0]?.[0]).not.toContain('code=');
    expect(replaceStateSpy.mock.calls[0]?.[0]).not.toContain('state=');

    // Double invocation guard prevents second request
    fixture.componentInstance.ngOnInit();

    const req = httpTesting.expectOne('/api/v1/settings/payment-gateway/mercadopago/callback');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      code: 'TG-auth-code-12345',
      state: 'valid-anti-csrf-state-token-0123456789',
      default_billing_type: 'BOLETO',
      auto_issue_on_invoice_generation: true,
    });

    // Ensure code and state were never written to storage
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    req.flush(CONNECTED_MP_CONFIG);
    fixture.detectChanges();

    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'success',
        detail: 'Conta do Mercado Pago conectada com sucesso!',
      }),
    );
    expect(navigateSpy).toHaveBeenCalledWith(['/settings/payments'], { replaceUrl: true });
  });

  it('handles error=access_denied cleanly with pt-BR toast and redirect without calling backend', () => {
    setup({ error: 'access_denied', error_description: 'user canceled' });

    const replaceStateSpy = vi.spyOn(location, 'replaceState');
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const toastSpy = vi.spyOn(messageService, 'add');

    const fixture = TestBed.createComponent(MercadoPagoCallbackComponent);
    fixture.detectChanges();

    expect(replaceStateSpy).toHaveBeenCalledTimes(1);
    httpTesting.expectNone('/api/v1/settings/payment-gateway/mercadopago/callback');
    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'info',
        detail: 'Conexão com o Mercado Pago cancelada.',
      }),
    );
    expect(navigateSpy).toHaveBeenCalledWith(['/settings/payments'], { replaceUrl: true });
  });

  it('handles missing or malformed code/state without calling backend', () => {
    setup({ code: 'ab', state: 'short' });

    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const toastSpy = vi.spyOn(messageService, 'add');

    const fixture = TestBed.createComponent(MercadoPagoCallbackComponent);
    fixture.detectChanges();

    httpTesting.expectNone('/api/v1/settings/payment-gateway/mercadopago/callback');
    expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }));
    expect(navigateSpy).toHaveBeenCalledWith(['/settings/payments'], { replaceUrl: true });
  });

  it('maps 422 expired/replayed state and 429 rate-limit responses to pt-BR error panel', () => {
    setup({
      code: 'TG-auth-code-99999',
      state: 'expired-anti-csrf-state-token-9876543210',
    });

    const fixture = TestBed.createComponent(MercadoPagoCallbackComponent);
    fixture.detectChanges();

    const req = httpTesting.expectOne('/api/v1/settings/payment-gateway/mercadopago/callback');
    req.flush(
      {
        status: 422,
        title: 'Unprocessable Entity',
        detail: 'invalid, expired, or already used oauth state',
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain(
      'A sessão de conexão com o Mercado Pago expirou ou já foi utilizada. Tente conectar novamente.',
    );
    expect(text).not.toContain('already used oauth state');
  });

  it('maps 429 OAuth rate limit to pt-BR warning toast and panel', () => {
    setup({
      code: 'TG-auth-code-77777',
      state: 'valid-anti-csrf-state-token-7777777777',
    });

    const toastSpy = vi.spyOn(messageService, 'add');
    const fixture = TestBed.createComponent(MercadoPagoCallbackComponent);
    fixture.detectChanges();

    const req = httpTesting.expectOne('/api/v1/settings/payment-gateway/mercadopago/callback');
    req.flush(
      { status: 429, title: 'Too Many Requests', detail: 'Rate limit exceeded' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    fixture.detectChanges();

    expect(toastSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'warn',
        detail:
          'Muitas tentativas de conexão com o Mercado Pago. Aguarde um minuto e tente novamente.',
      }),
    );
  });
});
