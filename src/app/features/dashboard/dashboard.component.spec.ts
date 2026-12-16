import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { DashboardSummaryResponse, ExpenseResponse, InvoiceResponse } from '../../core/api/api-types';
import { DashboardAlertsStore } from '../../core/state/dashboard-alerts.store';
import { DashboardComponent } from './dashboard.component';
import {
  buildFinancialChartBuckets,
  buildUnitDistribution,
  computeSafePercent,
} from './dashboard.service';

registerLocaleData(localePt, 'pt-BR');

const EMPTY_SUMMARY: DashboardSummaryResponse = {
  units: {
    total: 0,
    available: 0,
    occupied: 0,
    notice_period: 0,
    maintenance: 0,
    reserved: 0,
    occupancy_rate_percent: 0,
  },
  financials: {
    reference_month: '2026-11-01',
    expected_revenue_cents: 0,
    received_revenue_cents: 0,
    overdue_total_cents: 0,
    total_expenses_cents: 0,
    net_cash_flow_cents: 0,
  },
  alerts: {
    expiring_leases: [],
    readjustment_due_leases: [],
    upcoming_due_invoices: [],
  },
  onboarding: {
    has_property: false,
    has_unit: false,
    has_tenant: false,
    has_lease: false,
    has_payment_gateway: false,
    has_invoice: false,
    has_signature: false,
    completed_steps: 0,
    total_steps: 5,
  },
};

const POPULATED_SUMMARY: DashboardSummaryResponse = {
  units: {
    total: 10,
    available: 1,
    occupied: 8,
    notice_period: 0,
    maintenance: 1,
    reserved: 0,
    occupancy_rate_percent: 80,
  },
  financials: {
    reference_month: '2026-11-01',
    expected_revenue_cents: 1000000,
    received_revenue_cents: 850000,
    overdue_total_cents: 150000,
    total_expenses_cents: 200000,
    net_cash_flow_cents: 650000,
  },
  alerts: {
    expiring_leases: [
      {
        lease_id: 'lease-1',
        unit_id: 'unit-1',
        unit_identifier: 'Kitnet 01',
        tenant_id: 'tenant-1',
        tenant_name: 'Maria Silva',
        target_date: '2026-12-20',
        days_remaining: 21,
        readjustment_index: 'IPCA',
        rent_amount_cents: 120000,
      },
    ],
    readjustment_due_leases: [],
    upcoming_due_invoices: [
      {
        invoice_id: 'inv-1',
        lease_id: 'lease-1',
        unit_id: 'unit-1',
        unit_identifier: 'Kitnet 01',
        tenant_id: 'tenant-1',
        tenant_name: 'Maria Silva',
        reference_month: '2026-11-01',
        due_date: '2026-12-03',
        days_until_due: 4,
        total_amount_cents: 120000,
      },
    ],
  },
  onboarding: {
    has_property: true,
    has_unit: true,
    has_tenant: true,
    has_lease: true,
    has_payment_gateway: true,
    has_invoice: true,
    has_signature: false,
    completed_steps: 5,
    total_steps: 5,
  },
};

const SAMPLE_INVOICES: InvoiceResponse[] = [
  {
    id: 'inv-1',
    organization_id: 'org-1',
    lease_id: 'lease-1',
    unit_id: 'unit-1',
    tenant_id: 'tenant-1',
    reference_month: '2026-11-01',
    due_date: '2026-11-10',
    total_amount_cents: 120000,
    fine_cents: 0,
    interest_cents: 0,
    total_due_cents: 120000,
    paid_amount_cents: 120000,
    status: 'PAID',
    charge_kind: 'MONTHLY',
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-05T00:00:00Z',
  },
  {
    id: 'inv-2',
    organization_id: 'org-1',
    lease_id: 'lease-2',
    unit_id: 'unit-2',
    tenant_id: 'tenant-2',
    reference_month: '2026-11-01',
    due_date: '2026-11-15',
    total_amount_cents: 150000,
    fine_cents: 3000,
    interest_cents: 500,
    total_due_cents: 153500,
    paid_amount_cents: 0,
    status: 'OVERDUE',
    charge_kind: 'MONTHLY',
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-16T00:00:00Z',
  },
];

const SAMPLE_EXPENSES: ExpenseResponse[] = [
  {
    id: 'exp-1',
    organization_id: 'org-1',
    property_id: 'prop-1',
    unit_id: null,
    category: 'MAINTENANCE',
    description: 'Troca de bomba d’água',
    amount_cents: 45000,
    expense_date: '2026-11-08',
    created_at: '2026-11-08T10:00:00Z',
  },
];

describe('Dashboard', () => {
  describe('pure helpers', () => {
    it('computes percentages safely without NaN for zero denominators', () => {
      expect(computeSafePercent(0, 0)).toBe(0);
      expect(computeSafePercent(850000, 1000000)).toBe(85);
      expect(computeSafePercent(Number.NaN, 100)).toBe(0);
    });

    it('builds monthly, quarterly, and annual buckets in exact integer cents', () => {
      const monthly = buildFinancialChartBuckets(
        SAMPLE_INVOICES,
        SAMPLE_EXPENSES,
        'monthly',
        '2026-11-01'
      );
      expect(monthly.length).toBe(6);
      const nov = monthly[monthly.length - 1];
      expect(nov.monthFilter).toBe('2026-11');
      expect(nov.receivedCents).toBe(120000);
      expect(nov.pendingOverdueCents).toBe(153500);
      expect(nov.expensesCents).toBe(45000);

      const quarterly = buildFinancialChartBuckets(
        SAMPLE_INVOICES,
        SAMPLE_EXPENSES,
        'quarterly',
        '2026-11-01'
      );
      expect(quarterly.length).toBe(4);
      expect(quarterly[3].label).toBe('4T/26');
      expect(quarterly[3].receivedCents).toBe(120000);

      const annual = buildFinancialChartBuckets(
        SAMPLE_INVOICES,
        SAMPLE_EXPENSES,
        'annual',
        '2026-11-01'
      );
      expect(annual.length).toBe(12);
    });

    it('builds unit distribution safely when total is 0', () => {
      const rows = buildUnitDistribution(EMPTY_SUMMARY.units);
      expect(rows.every((r) => r.percent === 0 && !Number.isNaN(r.percent))).toBe(true);
    });
  });

  describe('DashboardComponent', () => {
    let httpTesting: HttpTestingController;
    let alertsStore: DashboardAlertsStore;
    let router: Router;

    beforeEach(async () => {
      window.localStorage.removeItem('km_onboarding_dismissed');
      await TestBed.configureTestingModule({
        imports: [DashboardComponent],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: LOCALE_ID, useValue: 'pt-BR' },
        ],
      }).compileComponents();

      httpTesting = TestBed.inject(HttpTestingController);
      alertsStore = TestBed.inject(DashboardAlertsStore);
      router = TestBed.inject(Router);
    });

    afterEach(() => {
      window.localStorage.removeItem('km_onboarding_dismissed');
      httpTesting.verify();
    });

    function flushDashboardRequests(
      summary: DashboardSummaryResponse,
      invoices: InvoiceResponse[],
      expenses: ExpenseResponse[]
    ): void {
      httpTesting.expectOne('/api/v1/dashboard/summary').flush(summary);
      httpTesting
        .expectOne((req) => req.url === '/api/v1/invoices')
        .flush({ data: invoices, limit: 100, offset: 0 });
      httpTesting
        .expectOne((req) => req.url === '/api/v1/expenses')
        .flush({ data: expenses, limit: 100, offset: 0 });
      httpTesting
        .expectOne((req) => req.url === '/api/v1/units')
        .flush({ data: [], limit: 100, offset: 0 });
      httpTesting
        .expectOne((req) => req.url === '/api/v1/tenants')
        .flush({ data: [], limit: 100, offset: 0 });
    }

    it('renders clean empty state with zero NaN values when organization has 0 units/invoices', () => {
      const fixture = TestBed.createComponent(DashboardComponent);
      fixture.detectChanges();

      flushDashboardRequests(EMPTY_SUMMARY, [], []);
      fixture.detectChanges();

      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).not.toContain('NaN');
      expect(text).toContain('R$ 0,00');
      expect(text).toContain('0%');
      expect(text).toContain('Em dia');
      expect(text).toContain('Comece cadastrando seu primeiro empreendimento');
      expect(alertsStore.totalCount()).toBe(0);
    });

    it('renders KPIs, syncs DashboardAlertsStore, and navigates when clicking an invoice row', () => {
      const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      const fixture = TestBed.createComponent(DashboardComponent);
      fixture.detectChanges();

      flushDashboardRequests(POPULATED_SUMMARY, SAMPLE_INVOICES, SAMPLE_EXPENSES);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const text = el.textContent ?? '';
      expect(text).toContain('R$ 8.500,00');
      expect(text).toContain('85% recebido');
      expect(text).toContain('R$ 6.500,00');
      expect(text).toContain('80%');
      expect(text).toContain('8/10 unidades');
      expect(text).toContain('R$ 1.500,00');
      expect(alertsStore.totalCount()).toBe(2);

      const firstRow = el.querySelector('tr.km-clickable-row') as HTMLElement | null;
      expect(firstRow).toBeTruthy();
      firstRow?.click();

      expect(navigateSpy).toHaveBeenCalledWith(['/billing/invoices'], {
        queryParams: { invoiceId: 'inv-2' },
      });
    });

    it('dismisses the Comece em 5 minutos card and persists across reloads', () => {
      const fixture = TestBed.createComponent(DashboardComponent);
      fixture.detectChanges();

      flushDashboardRequests(EMPTY_SUMMARY, [], []);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('Comece em 5 minutos');

      const closeBtn = el.querySelector(
        'button[aria-label="Fechar guia Comece em 5 minutos"]'
      ) as HTMLButtonElement | null;
      expect(closeBtn).toBeTruthy();
      closeBtn?.click();
      fixture.detectChanges();

      expect(el.textContent).not.toContain('Comece em 5 minutos');
      expect(window.localStorage.getItem('km_onboarding_dismissed')).toBe('1');

      // Re-mounting the component respects the saved dismissal state.
      const reloaded = TestBed.createComponent(DashboardComponent);
      reloaded.detectChanges();
      flushDashboardRequests(EMPTY_SUMMARY, [], []);
      reloaded.detectChanges();
      expect((reloaded.nativeElement as HTMLElement).textContent).not.toContain(
        'Comece em 5 minutos'
      );
    });
  });
});
