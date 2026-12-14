import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { PortalAccessResponse, TenantResponse } from '../../core/api/api-types';
import { TenantPortalAccessPanelComponent } from './tenant-portal-access-panel.component';

registerLocaleData(localePt, 'pt-BR');

const BASE_TENANT: TenantResponse = {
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

const PROVISIONED_ACCESS: PortalAccessResponse = {
  id: 'portal-acc-1',
  tenant_id: 'tenant-1',
  email: 'maria@email.com',
  is_active: true,
  must_change_password: true,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

describe('TenantPortalAccessPanelComponent', () => {
  let httpTesting: HttpTestingController;
  let confirmationService: ConfirmationService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TenantPortalAccessPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        ConfirmationService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    confirmationService = TestBed.inject(ConfirmationService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('shows empty state on 404, provisions access with generated strong password, shows one-time credentials, and clears password on close', () => {
    const fixture = TestBed.createComponent(TenantPortalAccessPanelComponent);
    fixture.componentRef.setInput('tenant', BASE_TENANT);
    fixture.detectChanges();

    httpTesting
      .expectOne('/api/v1/tenants/tenant-1/portal-access')
      .flush({ title: 'Not Found', status: 404 }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Criar acesso ao portal');

    // Open provisioning dialog, generate secure password, and submit
    const cmp = fixture.componentInstance as unknown as {
      openCreateDialog: () => void;
      generateInitialPassword: () => void;
      submitCreateAccess: () => void;
      clearRevealedCredentials: () => void;
      createForm: { controls: { email: { value: string }; initialPassword: { value: string } } };
      revealedCredentials: () => { temporaryPassword: string; email: string; portalUrl: string } | null;
    };

    cmp.openCreateDialog();
    expect(cmp.createForm.controls.email.value).toBe('maria@email.com');

    cmp.generateInitialPassword();
    const generatedPwd = cmp.createForm.controls.initialPassword.value;
    expect(generatedPwd.length).toBeGreaterThanOrEqual(10);
    expect(/[A-Z]/.test(generatedPwd)).toBe(true);
    expect(/[a-z]/.test(generatedPwd)).toBe(true);
    expect(/\d/.test(generatedPwd)).toBe(true);

    cmp.submitCreateAccess();

    const postReq = httpTesting.expectOne('/api/v1/tenants/tenant-1/portal-access');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      email: 'maria@email.com',
      initial_password: generatedPwd,
    });
    postReq.flush(PROVISIONED_ACCESS);
    fixture.detectChanges();

    const afterCreateText = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(afterCreateText).toContain('/portal/login');
    expect(afterCreateText).toContain(generatedPwd);
    expect(afterCreateText).toContain('Copiar dados de acesso');
    expect(afterCreateText).toContain('Ativo');
    expect(afterCreateText).toContain('Aguardando troca de senha');

    // Closing the credentials box clears temporary password from memory
    cmp.clearRevealedCredentials();
    fixture.detectChanges();
    expect(cmp.revealedCredentials()).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').not.toContain(generatedPwd);
  });

  it('displays locked status pill, allows ADMIN unlock, and confirms deactivation', () => {
    const fixture = TestBed.createComponent(TenantPortalAccessPanelComponent);
    fixture.componentRef.setInput('tenant', BASE_TENANT);
    fixture.detectChanges();

    const futureLock = new Date(Date.now() + 10 * 60_000).toISOString();
    httpTesting.expectOne('/api/v1/tenants/tenant-1/portal-access').flush({
      ...PROVISIONED_ACCESS,
      locked_until: futureLock,
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Bloqueado temporariamente');
    expect(text).toContain('Desbloquear conta');
    expect(text).toContain('Redefinir senha');
    expect(text).toContain('Desativar acesso');

    const cmp = fixture.componentInstance as unknown as {
      unlockAccount: () => void;
      confirmToggleActive: () => void;
    };

    // Unlock
    cmp.unlockAccount();
    const unlockReq = httpTesting.expectOne('/api/v1/tenants/tenant-1/portal-access');
    expect(unlockReq.request.method).toBe('PATCH');
    expect(unlockReq.request.body).toEqual({ unlock: true });
    unlockReq.flush(PROVISIONED_ACCESS);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').not.toContain(
      'Bloqueado temporariamente'
    );

    // Deactivate with ConfirmationService
    const confirmSpy = vi.spyOn(confirmationService, 'confirm').mockImplementation((cfg: Confirmation) => {
      cfg.accept?.();
      return confirmationService;
    });

    cmp.confirmToggleActive();
    expect(confirmSpy).toHaveBeenCalled();

    const deleteReq = httpTesting.expectOne('/api/v1/tenants/tenant-1/portal-access');
    expect(deleteReq.request.method).toBe('DELETE');
    deleteReq.flush(null);
    fixture.detectChanges();

    const afterRevoke = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(afterRevoke).toContain('Inativo');
    expect(afterRevoke).toContain('Reativar acesso');
  });

  it('disables portal access creation for LGPD-anonymized tenants', () => {
    const fixture = TestBed.createComponent(TenantPortalAccessPanelComponent);
    fixture.componentRef.setInput('tenant', {
      ...BASE_TENANT,
      anonymized_at: '2026-12-01T12:00:00Z',
    });
    fixture.detectChanges();

    httpTesting
      .expectOne('/api/v1/tenants/tenant-1/portal-access')
      .flush({ status: 404 }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('anonimizados (LGPD)');

    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button'
    ) as HTMLButtonElement | null;
    expect(button?.disabled).toBe(true);
  });
});
