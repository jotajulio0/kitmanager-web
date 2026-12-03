import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { PortalPreferencesCardComponent } from './portal-preferences-card.component';

registerLocaleData(localePt, 'pt-BR');

describe('PortalPreferencesCardComponent', () => {
  let httpTesting: HttpTestingController;
  let portalAuthStore: PortalAuthStore;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalPreferencesCardComponent],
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
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function seedPortalProfile(whatsappEnabled = true, mustChangePassword = false): void {
    portalAuthStore.login({ email: 'maria@portal.test', password: 'StrongPassword1' }).subscribe();
    httpTesting.expectOne('/api/v1/portal/auth/login').flush({
      access_token: 'portal-tok',
      token_type: 'Bearer',
      expires_at: '2026-12-03T15:00:00Z',
      must_change_password: mustChangePassword,
      account: {
        id: 'acc-1',
        organization_id: 'org-1',
        tenant_id: 'ten-1',
        tenant_name: 'Maria Oliveira',
        email: 'maria@portal.test',
        must_change_password: mustChangePassword,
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
      organization_name: 'Imobiliária Central',
      must_change_password: mustChangePassword,
      whatsapp_notifications_enabled: whatsappEnabled,
    });
  }

  it('sends strict PATCH /api/v1/portal/preferences payload and updates PortalAuthStore', () => {
    seedPortalProfile(true);

    const fixture = TestBed.createComponent(PortalPreferencesCardComponent);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('somente envio (sem resposta)');
    expect(text).toContain('Ativadas');

    const cmp = fixture.componentInstance as unknown as {
      onToggleChange: (next: boolean) => void;
      enabled: () => boolean;
    };
    cmp.onToggleChange(false);

    const patchReq = httpTesting.expectOne('/api/v1/portal/preferences');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ whatsapp_notifications_enabled: false });
    expect(Object.keys(patchReq.request.body as Record<string, unknown>)).toEqual([
      'whatsapp_notifications_enabled',
    ]);
    patchReq.flush({ whatsapp_notifications_enabled: false, whatsapp_opt_in_at: null });
    fixture.detectChanges();

    expect(cmp.enabled()).toBe(false);
    expect(portalAuthStore.tenantProfile()?.whatsappNotificationsEnabled).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('Desativadas');
  });

  it('reverts toggle and renders pt-BR rate limit message on 429', () => {
    seedPortalProfile(true);

    const fixture = TestBed.createComponent(PortalPreferencesCardComponent);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      onToggleChange: (next: boolean) => void;
      enabled: () => boolean;
      errorMessage: () => string | null;
    };
    cmp.onToggleChange(false);

    httpTesting
      .expectOne('/api/v1/portal/preferences')
      .flush(
        { title: 'Too Many Requests', status: 429, detail: 'Rate limit exceeded' },
        { status: 429, statusText: 'Too Many Requests' }
      );
    fixture.detectChanges();

    expect(cmp.enabled()).toBe(true);
    expect(cmp.errorMessage()).toBe(
      'Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.'
    );
  });

  it('clears portal session and redirects to /portal/login on 401 revoked account', () => {
    seedPortalProfile(true);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(PortalPreferencesCardComponent);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      onToggleChange: (next: boolean) => void;
    };
    cmp.onToggleChange(false);

    httpTesting
      .expectOne('/api/v1/portal/preferences')
      .flush(
        { title: 'Unauthorized', status: 401, detail: 'Portal account revoked' },
        { status: 401, statusText: 'Unauthorized' }
      );
    fixture.detectChanges();

    expect(portalAuthStore.isAuthenticated()).toBe(false);
    expect(navSpy).toHaveBeenCalledWith('/portal/login');
  });

  it('blocks preference updates while must_change_password is true', () => {
    seedPortalProfile(true, true);

    const fixture = TestBed.createComponent(PortalPreferencesCardComponent);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      onToggleChange: (next: boolean) => void;
    };
    cmp.onToggleChange(false);

    expect(httpTesting.match('/api/v1/portal/preferences').length).toBe(0);
  });
});
