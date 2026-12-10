import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { TenantHistoryResponse, TenantResponse, UserRole } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { TenantsPageComponent } from './tenants-page.component';

registerLocaleData(localePt, 'pt-BR');

const SAMPLE_TENANT: TenantResponse = {
  id: 'tenant-1',
  organization_id: 'org-1',
  full_name: 'Maria Oliveira',
  cpf: '52998224725',
  document_type: 'CPF',
  rg: '12.345.678-9',
  phone: '11987654321',
  email: 'maria@email.com',
  emergency_contact_name: 'João Oliveira',
  emergency_contact_phone: '11999998888',
  profession: 'Analista',
  monthly_income_cents: 450000,
  whatsapp_notifications_enabled: true,
  whatsapp_opt_in_at: '2026-10-01T10:00:00Z',
  anonymized_at: null,
  created_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-01T10:00:00Z',
};

const SAMPLE_HISTORY: TenantHistoryResponse = {
  tenant: SAMPLE_TENANT,
  leases: [
    {
      id: 'lease-1',
      unit_id: 'unit-1',
      unit_identifier: 'Kitnet 01',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      due_day: 5,
      rent_amount_cents: 120000,
      condo_fee_cents: 15000,
      readjustment_index: 'IPCA',
      guarantee_type: 'DEPOSIT',
      deposit_amount_cents: 240000,
      status: 'ACTIVE',
    },
  ],
  punctuality: {
    total_invoices: 10,
    paid_on_time_count: 9,
    paid_late_count: 1,
    overdue_count: 0,
    pending_count: 0,
  },
};

describe('TenantsPageComponent RBAC & Master-Detail', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TenantsPageComponent],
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
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function loginAs(role: UserRole): void {
    authStore.login({ email: 'user@kitnets.com', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'tok',
      token_type: 'Bearer',
      expires_at: '2026-11-29T23:00:00Z',
      user: {
        id: 'u1',
        organization_id: 'org-1',
        name: 'Usuário Teste',
        email: 'user@kitnets.com',
        role,
      },
    });
  }

  function flushTenantWorkspace(): void {
    httpTesting
      .expectOne((r) => r.url === '/api/v1/tenants')
      .flush({ data: [SAMPLE_TENANT], limit: 100, offset: 0 });
    httpTesting.expectOne('/api/v1/tenants/tenant-1/history').flush(SAMPLE_HISTORY);
    httpTesting.expectOne('/api/v1/tenants/tenant-1/attachments').flush({ data: [] });
  }

  it('hides all mutating actions, portal access, and LGPD section for VIEWER', () => {
    loginAs('VIEWER');

    const fixture = TestBed.createComponent(TenantsPageComponent);
    fixture.detectChanges();
    flushTenantWorkspace();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Maria Oliveira');
    expect(text).toContain('529.982.247-25');
    expect(text).toContain('Total de Faturas:');
    expect(text).toContain('Pagas em Dia:');
    expect(text).not.toContain('Novo Inquilino');
    expect(text).not.toContain('Editar');
    expect(text).not.toContain('Excluir');
    expect(text).not.toContain('Enviar documento');
    expect(text).not.toContain('Acesso ao Portal do Inquilino');
    expect(text).not.toContain('Privacidade e LGPD');
    expect(text).not.toContain('Anonimizar Dados (LGPD)');
  });

  it('allows create/edit/delete/upload for MANAGER but strictly hides portal access and LGPD anonymization', () => {
    loginAs('MANAGER');

    const fixture = TestBed.createComponent(TenantsPageComponent);
    fixture.detectChanges();
    flushTenantWorkspace();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Novo Inquilino');
    expect(text).toContain('Editar');
    expect(text).toContain('Excluir');
    expect(text).toContain('Enviar documento');
    expect(text).not.toContain('Acesso ao Portal do Inquilino');
    expect(text).not.toContain('Privacidade e LGPD');
    expect(text).not.toContain('Anonimizar Dados (LGPD)');
  });

  it('renders Acesso ao Portal do Inquilino and Privacidade e LGPD sections strictly for ADMIN', () => {
    loginAs('ADMIN');

    const fixture = TestBed.createComponent(TenantsPageComponent);
    fixture.detectChanges();
    flushTenantWorkspace();
    fixture.detectChanges();

    httpTesting
      .expectOne('/api/v1/tenants/tenant-1/portal-access')
      .flush({ title: 'Not Found', status: 404 }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Acesso ao Portal do Inquilino');
    expect(text).toContain('Criar acesso ao portal');
    expect(text).toContain('Privacidade e LGPD');
    expect(text).toContain('Anonimizar Dados (LGPD)');
    expect(text).toContain('Notificações WhatsApp');
    expect(text).toContain('Ativadas');
  });

  it('hides WhatsApp notifications indicator for anonymized tenants', () => {
    loginAs('ADMIN');
    const anonymizedTenant: TenantResponse = {
      ...SAMPLE_TENANT,
      id: 'tenant-anon',
      full_name: 'Inquilino Anonimizado',
      whatsapp_notifications_enabled: false,
      whatsapp_opt_in_at: null,
      anonymized_at: '2026-11-15T10:00:00Z',
    };

    const fixture = TestBed.createComponent(TenantsPageComponent);
    fixture.detectChanges();
    httpTesting
      .expectOne((r) => r.url === '/api/v1/tenants')
      .flush({ data: [anonymizedTenant], limit: 100, offset: 0 });
    httpTesting.expectOne('/api/v1/tenants/tenant-anon/history').flush({
      ...SAMPLE_HISTORY,
      tenant: anonymizedTenant,
    });
    httpTesting.expectOne('/api/v1/tenants/tenant-anon/attachments').flush({ data: [] });
    fixture.detectChanges();
    httpTesting
      .expectOne('/api/v1/tenants/tenant-anon/portal-access')
      .flush({ title: 'Not Found', status: 404 }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Anonimizado (LGPD)');
    expect(text).not.toContain('Notificações WhatsApp');
    expect(text).not.toContain('E-mail do inquilino não cadastrado');
  });

  it('displays legacy missing-email warning banner for active tenants without email', () => {
    loginAs('MANAGER');
    const legacyTenant: TenantResponse = {
      ...SAMPLE_TENANT,
      id: 'tenant-no-email',
      email: null,
    };

    const fixture = TestBed.createComponent(TenantsPageComponent);
    fixture.detectChanges();
    httpTesting
      .expectOne((r) => r.url === '/api/v1/tenants')
      .flush({ data: [legacyTenant], limit: 100, offset: 0 });
    httpTesting.expectOne('/api/v1/tenants/tenant-no-email/history').flush({
      ...SAMPLE_HISTORY,
      tenant: legacyTenant,
    });
    httpTesting.expectOne('/api/v1/tenants/tenant-no-email/attachments').flush({ data: [] });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Sem e-mail');
    expect(text).toContain('E-mail do inquilino não cadastrado');
    expect(text).toContain('Cadastrar e-mail');
  });
});
