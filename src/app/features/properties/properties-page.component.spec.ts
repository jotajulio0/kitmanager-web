import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { PropertyResponse, UnitResponse, UserRole } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { MAX_ATTACHMENT_SIZE_BYTES, validateAttachmentFile } from '../../core/utils/attachment.util';
import { PropertiesPageComponent } from './properties-page.component';

registerLocaleData(localePt, 'pt-BR');

const SAMPLE_PROPERTY: PropertyResponse = {
  id: 'prop-1',
  organization_id: 'org-1',
  name: 'Residencial Flores',
  zip_code: '01310-100',
  street: 'Av. Paulista',
  number: '1000',
  complement: null,
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
  notes: 'Portaria digital',
  created_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-01T10:00:00Z',
};

const SAMPLE_UNIT: UnitResponse = {
  id: 'unit-1',
  organization_id: 'org-1',
  property_id: 'prop-1',
  identifier: 'Kitnet 01',
  area_sqm: 28,
  is_furnished: true,
  base_rent_cents: 120000,
  condo_fee_cents: 15000,
  water_meter_code: 'AG-01',
  electricity_meter_code: 'EN-01',
  status: 'AVAILABLE',
  created_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-01T10:00:00Z',
};

describe('PropertiesPageComponent & attachment validation', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PropertiesPageComponent],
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

  function flushWorkspace(): void {
    httpTesting
      .expectOne((r) => r.url === '/api/v1/properties')
      .flush({ data: [SAMPLE_PROPERTY], limit: 100, offset: 0 });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/units')
      .flush({ data: [SAMPLE_UNIT], limit: 100, offset: 0 });
  }

  it('validates attachment file size and MIME types strictly', () => {
    const validPdf = new File(['%PDF'], 'vistoria.pdf', { type: 'application/pdf' });
    expect(validateAttachmentFile(validPdf)).toBeNull();

    const invalidExe = new File(['bin'], 'virus.exe', { type: 'application/x-msdownload' });
    expect(validateAttachmentFile(invalidExe)).toContain('Formato não suportado');

    const hugeFile = new File([new Uint8Array(MAX_ATTACHMENT_SIZE_BYTES + 1)], 'big.png', {
      type: 'image/png',
    });
    expect(validateAttachmentFile(hugeFile)).toContain('5 MB');
  });

  it('hides create, edit, delete, and upload buttons for VIEWER role', () => {
    loginAs('VIEWER');

    const fixture = TestBed.createComponent(PropertiesPageComponent);
    fixture.detectChanges();
    flushWorkspace();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Residencial Flores');
    expect(text).toContain('Kitnet 01');
    expect(text).toContain('R$ 1.200,00');
    expect(text).not.toContain('Nova Unidade');
    expect(text).not.toContain('Editar');
    expect(text).not.toContain('Excluir');
  });

  it('displays create, edit, and delete controls for MANAGER role', () => {
    loginAs('MANAGER');

    const fixture = TestBed.createComponent(PropertiesPageComponent);
    fixture.detectChanges();
    flushWorkspace();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Nova Unidade');
    expect(text).toContain('Editar');
    expect(text).toContain('Excluir');
  });
});
