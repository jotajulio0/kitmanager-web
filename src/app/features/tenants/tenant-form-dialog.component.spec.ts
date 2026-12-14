import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { TenantResponse } from '../../core/api/api-types';
import { TenantFormDialogComponent } from './tenant-form-dialog.component';

registerLocaleData(localePt, 'pt-BR');

const LEGACY_TENANT_WITHOUT_EMAIL: TenantResponse = {
  id: 'tenant-legacy',
  organization_id: 'org-1',
  full_name: 'Carlos Antigo',
  cpf: '52998224725',
  document_type: 'CPF',
  rg: null,
  phone: '11987654321',
  email: null,
  emergency_contact_name: null,
  emergency_contact_phone: null,
  profession: null,
  monthly_income_cents: 300000,
  whatsapp_notifications_enabled: true,
  whatsapp_opt_in_at: null,
  anonymized_at: null,
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
};

describe('TenantFormDialogComponent', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TenantFormDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('requires a valid email on tenant creation and shows pt-BR validation messages', () => {
    const fixture = TestBed.createComponent(TenantFormDialogComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('tenant', null);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      form: {
        patchValue(v: Record<string, unknown>): void;
        invalid: boolean;
      };
      emailErrorMessage(): string;
      onSubmit(): void;
    };

    cmp.form.patchValue({
      full_name: 'Ana Paula',
      cpf: '529.982.247-25',
      phone: '(11) 98765-4321',
      email: '',
    });
    cmp.onSubmit();
    fixture.detectChanges();

    expect(cmp.form.invalid).toBe(true);
    expect(cmp.emailErrorMessage()).toBe('O e-mail do inquilino é obrigatório.');
    httpTesting.expectNone('/api/v1/tenants');

    cmp.form.patchValue({ email: 'email-invalido' });
    cmp.onSubmit();
    fixture.detectChanges();

    expect(cmp.form.invalid).toBe(true);
    expect(cmp.emailErrorMessage()).toBe('Informe um e-mail válido.');
    httpTesting.expectNone('/api/v1/tenants');

    cmp.form.patchValue({ email: ' ana@email.com ' });
    cmp.onSubmit();

    const postReq = httpTesting.expectOne('/api/v1/tenants');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body.email).toBe('ana@email.com');
    postReq.flush({ ...LEGACY_TENANT_WITHOUT_EMAIL, id: 't-new', email: 'ana@email.com' });
  });

  it('flags legacy tenants missing email inside edit dialog and blocks submit until email is provided', () => {
    const fixture = TestBed.createComponent(TenantFormDialogComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('tenant', LEGACY_TENANT_WITHOUT_EMAIL);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      isLegacyMissingEmail(): boolean;
      onSubmit(): void;
      form: { patchValue(v: Record<string, unknown>): void };
    };

    expect(cmp.isLegacyMissingEmail()).toBe(true);
    cmp.onSubmit();
    httpTesting.expectNone('/api/v1/tenants/tenant-legacy');

    cmp.form.patchValue({ email: 'carlos@email.com' });
    cmp.onSubmit();

    const putReq = httpTesting.expectOne('/api/v1/tenants/tenant-legacy');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.email).toBe('carlos@email.com');
    putReq.flush({ ...LEGACY_TENANT_WITHOUT_EMAIL, email: 'carlos@email.com' });
  });
});
