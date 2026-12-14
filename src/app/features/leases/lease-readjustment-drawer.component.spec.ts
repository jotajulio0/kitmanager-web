import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { Component, LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import {
  LeaseReadjustmentResponse,
  LeaseResponse,
  ReadjustmentPreviewResponse,
  UserRole,
} from '../../core/api/api-types';
import { AuthStore, AuthUser } from '../../core/auth/auth.store';
import { LeaseReadjustmentDrawerComponent } from './lease-readjustment-drawer.component';

registerLocaleData(localePt, 'pt-BR');

const ACTIVE_LEASE: LeaseResponse = {
  id: 'lease-1',
  organization_id: 'org-1',
  unit_id: 'unit-1',
  tenant_id: 'tenant-1',
  start_date: '2025-01-01',
  end_date: '2027-12-31',
  rent_amount_cents: 120_000,
  condo_fee_cents: 20_000,
  iptu_fee_cents: 0,
  due_day: 10,
  readjustment_index: 'IPCA',
  guarantee_type: 'DEPOSIT',
  deposit_amount_cents: 120_000,
  status: 'ACTIVE',
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

const BASE_PREVIEW: ReadjustmentPreviewResponse = {
  lease_id: 'lease-1',
  current_rent_cents: 120_000,
  suggested_new_rent_cents: 125_400,
  rent_delta_cents: 5_400,
  index_code: 'IPCA',
  raw_accumulated_rate_micros: 45_000,
  raw_accumulated_rate_percent: '4.50%',
  applied_rate_micros: 45_000,
  applied_rate_percent: '4.50%',
  deflation_floored: false,
  allow_negative: false,
  period_start: '2025-12-01',
  period_end: '2026-11-01',
  effective_month: '2026-12-01',
  already_readjusted_recently: false,
  last_readjustment_month: null,
  missing_index_data: false,
  monthly_rates: [
    { reference_month: '2026-10-01', rate_micros: 4_500, rate_percent: '0.45%' },
    { reference_month: '2026-11-01', rate_micros: 3_000, rate_percent: '0.30%' },
  ],
};

const CREATED_READJUSTMENT: LeaseReadjustmentResponse = {
  id: 'readj-1',
  organization_id: 'org-1',
  lease_id: 'lease-1',
  previous_rent_cents: 120_000,
  new_rent_cents: 125_400,
  rent_delta_cents: 5_400,
  index_code: 'MANUAL',
  applied_rate_micros: 45_000,
  applied_rate_percent: '4.50%',
  period_start: '2025-12-01',
  period_end: '2026-11-01',
  effective_month: '2026-12-01',
  notes: 'Acordo anual',
  applied_by: 'user-1',
  applied_at: '2026-12-06T12:00:00Z',
};

@Component({
  imports: [LeaseReadjustmentDrawerComponent],
  template: `
    <km-lease-readjustment-drawer
      [visible]="visible()"
      [lease]="lease()"
      unitLabel="Kitnet 01"
      propertyName="Residencial Sol"
      tenantName="Maria Silva"
      (visibleChange)="visible.set($event)"
      (readjusted)="lastReadjusted.set($event)"
    />
  `,
})
class DrawerHostComponent {
  readonly visible = signal(false);
  readonly lease = signal<LeaseResponse | null>(null);
  readonly lastReadjusted = signal<LeaseReadjustmentResponse | null>(null);
}

class MockAuthStore {
  readonly user = signal<AuthUser | null>(null);
  hasRole(roles: UserRole | readonly UserRole[]): boolean {
    const current = this.user();
    if (!current) {
      return false;
    }
    const list = Array.isArray(roles) ? roles : [roles];
    return list.includes(current.role);
  }
}

type DrawerInternals = LeaseReadjustmentDrawerComponent & {
  useManualRate: ReturnType<typeof signal<boolean>>;
  customRateInput: ReturnType<typeof signal<string>>;
  allowNegative: ReturnType<typeof signal<boolean>>;
  forceOverride: ReturnType<typeof signal<boolean>>;
  notifyTenant: ReturnType<typeof signal<boolean>>;
  notes: ReturnType<typeof signal<string>>;
  canSubmit: () => boolean;
  negativeCustomRateBlocked: () => boolean;
  applyReadjustment(): void;
  downloadAmendment(item: LeaseReadjustmentResponse): void;
};

describe('LeaseReadjustmentDrawerComponent', () => {
  let httpTesting: HttpTestingController;
  let mockAuthStore: MockAuthStore;

  beforeEach(async () => {
    mockAuthStore = new MockAuthStore();
    await TestBed.configureTestingModule({
      imports: [DrawerHostComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        MessageService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
        { provide: AuthStore, useValue: mockAuthStore },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    httpTesting.verify();
  });

  function setRole(role: UserRole): void {
    mockAuthStore.user.set({
      id: 'user-1',
      name: 'Usuário Teste',
      email: 'teste@kitnets.com.br',
      role,
      organizationId: 'org-1',
      organizationName: 'Kitnets Teste',
    });
  }

  function openDrawer(
    preview: ReadjustmentPreviewResponse = BASE_PREVIEW,
    history: LeaseReadjustmentResponse[] = [],
  ) {
    const fixture = TestBed.createComponent(DrawerHostComponent);
    fixture.componentInstance.lease.set(ACTIVE_LEASE);
    fixture.componentInstance.visible.set(true);
    fixture.detectChanges();

    const previewReq = httpTesting.expectOne((r) =>
      r.url.includes('/api/v1/leases/lease-1/readjustment-preview'),
    );
    previewReq.flush(preview);

    const historyReq = httpTesting.expectOne('/api/v1/leases/lease-1/readjustments');
    historyReq.flush({ data: history });

    if (history.length > 0) {
      httpTesting
        .expectOne((r) => r.url === '/api/v1/signatures')
        .flush({ data: [], total: 0, limit: 100, offset: 0 });
    }

    fixture.detectChanges();

    const drawer = fixture.debugElement.query(By.directive(LeaseReadjustmentDrawerComponent))
      .componentInstance as DrawerInternals;

    return { fixture, drawer };
  }

  it('displays deflation floor badge and blocks negative manual rate unless allow_negative is checked', () => {
    setRole('MANAGER');
    const { fixture, drawer } = openDrawer({
      ...BASE_PREVIEW,
      raw_accumulated_rate_micros: -15_000,
      raw_accumulated_rate_percent: '-1.50%',
      applied_rate_micros: 0,
      applied_rate_percent: '0.00%',
      deflation_floored: true,
      suggested_new_rent_cents: 120_000,
      rent_delta_cents: 0,
    });

    expect(document.body.textContent).toContain('Piso de deflação aplicado (0,00%)');

    drawer.useManualRate.set(true);
    drawer.customRateInput.set('-2,50');
    fixture.detectChanges();

    expect(drawer.negativeCustomRateBlocked()).toBe(true);
    expect(drawer.canSubmit()).toBe(false);

    drawer.allowNegative.set(true);
    fixture.detectChanges();
    expect(drawer.negativeCustomRateBlocked()).toBe(false);
    expect(drawer.canSubmit()).toBe(true);
  });

  it('enforces 11-month recent readjustment force confirmation and submits normalized custom rate', () => {
    setRole('ADMIN');
    const { fixture, drawer } = openDrawer({
      ...BASE_PREVIEW,
      already_readjusted_recently: true,
      last_readjustment_month: '2026-08-01',
    });

    expect(document.body.textContent).toContain('Contrato reajustado nos últimos 11 meses');
    expect(drawer.canSubmit()).toBe(false);

    drawer.forceOverride.set(true);
    drawer.useManualRate.set(true);
    drawer.customRateInput.set('4,50');
    drawer.notes.set('Acordo anual');
    fixture.detectChanges();

    expect(drawer.canSubmit()).toBe(true);
    drawer.applyReadjustment();

    const postReq = httpTesting.expectOne('/api/v1/leases/lease-1/readjust');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toMatchObject({
      custom_rate_percent: '4.50',
      allow_negative: false,
      force: true,
      notify_tenant: true,
      notes: 'Acordo anual',
    });
    postReq.flush(CREATED_READJUSTMENT, { status: 201, statusText: 'Created' });

    // Refreshes preview after creation
    httpTesting
      .expectOne((r) => r.url.includes('/api/v1/leases/lease-1/readjustment-preview'))
      .flush(BASE_PREVIEW);

    fixture.detectChanges();
    expect(fixture.componentInstance.lastReadjusted()?.id).toBe('readj-1');
    expect(document.body.textContent).toContain('Baixar Termo Aditivo (PDF)');
  });

  it('keeps VIEWER in read-only mode while allowing Amendment PDF Blob download with URL cleanup', () => {
    setRole('VIEWER');
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const { drawer } = openDrawer(BASE_PREVIEW, [CREATED_READJUSTMENT]);

    expect(drawer.canSubmit()).toBe(false);
    expect(document.body.textContent).toContain('Somente visualização');

    drawer.downloadAmendment(CREATED_READJUSTMENT);
    const pdfReq = httpTesting.expectOne(
      '/api/v1/leases/lease-1/readjustments/readj-1/amendment-pdf',
    );
    expect(pdfReq.request.responseType).toBe('blob');
    pdfReq.flush(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));

    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-pdf');
  });
});
