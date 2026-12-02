import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { PaymentGatewayConfigResponse } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { PaymentGatewaySettingsComponent } from './payment-gateway-settings.component';
import { TeamSettingsComponent } from './team-settings.component';

const MOCK_GATEWAY_CONFIG: PaymentGatewayConfigResponse = {
  id: 'gw-1',
  organization_id: 'org-1',
  provider: 'ASAAS',
  environment: 'SANDBOX',
  api_key_masked: '$aact_****1234',
  webhook_url: 'https://api.kitnetmanager.com.br/api/v1/webhooks/asaas/tok1234567890abcd',
  webhook_secret: 'whsec_one_time_secret_xyz',
  default_billing_type: 'UNDEFINED',
  auto_issue_on_invoice_generation: true,
  asaas_notifications_enabled: false,
  is_active: true,
  created_at: '2026-11-29T10:00:00Z',
  updated_at: '2026-11-29T10:00:00Z',
};

describe('Admin Settings (Team & Asaas Gateway)', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeamSettingsComponent, PaymentGatewaySettingsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        ConfirmationService,
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);
  });

  afterEach(() => {
    httpTesting.verify();
  });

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

    httpTesting.expectOne((r) => r.url === '/api/v1/organization/users').flush({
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
      (fixture.nativeElement as HTMLElement).querySelectorAll('button')
    ).filter((btn) => btn.textContent?.includes('Desativar'));
    expect(deactivateButtons.length).toBe(1);
  });

  it('displays translated Portuguese error when adding a team member with an existing email', () => {
    const fixture = TestBed.createComponent(TeamSettingsComponent);
    fixture.detectChanges();

    httpTesting.expectOne((r) => r.url === '/api/v1/organization/users').flush({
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
      { status: 409, statusText: 'Conflict' }
    );
    fixture.detectChanges();

    expect(cmp.serverError()?.title).toBe('Conflito de dados');
    expect(cmp.serverError()?.detail).toBe('Já existe um usuário cadastrado com este e-mail.');
  });

  it('shows onboarding on 404, reveals one-time webhook_secret on creation, and clears it on destroy', () => {
    const fixture = TestBed.createComponent(PaymentGatewaySettingsComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne('/api/v1/settings/payment-gateway')
      .flush({ title: 'Not Found', status: 404 }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Conecte sua conta Asaas'
    );

    const cmp = fixture.componentInstance as unknown as {
      startOnboarding(): void;
      form: { patchValue(v: Record<string, unknown>): void };
      onSubmit(): void;
      revealedWebhookSecret(): string | null;
    };

    cmp.startOnboarding();
    cmp.form.patchValue({ api_key: '$aact_YTU5YTE0M2M2N2I4MTliNzk0YTI5N2U5MzdjNWZmNDQ6OjAw' });
    cmp.onSubmit();

    const putReq = httpTesting.expectOne('/api/v1/settings/payment-gateway');
    expect(putReq.request.method).toBe('PUT');
    putReq.flush(MOCK_GATEWAY_CONFIG);
    fixture.detectChanges();

    expect(cmp.revealedWebhookSecret()).toBe('whsec_one_time_secret_xyz');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('whsec_one_time_secret_xyz');
    expect(text).toContain('exibido apenas uma vez');

    fixture.destroy();
    expect(cmp.revealedWebhookSecret()).toBeNull();
  });
});
