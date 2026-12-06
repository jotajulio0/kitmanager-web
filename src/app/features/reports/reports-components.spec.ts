import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import {
  DelinquencyReportResponse,
  ListEconomicIndicesResponse,
  ProfitabilityReportResponse,
  TaxSummaryResponse,
  UserRole,
} from '../../core/api/api-types';
import { AuthStore, AuthUser } from '../../core/auth/auth.store';
import { CashflowReportComponent } from './cashflow-report.component';
import { DelinquencyReportComponent } from './delinquency-report.component';
import { EconomicIndicesComponent } from './economic-indices.component';
import { ProfitabilityReportComponent } from './profitability-report.component';
import { TaxSummaryComponent } from './tax-summary.component';

registerLocaleData(localePt, 'pt-BR');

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

const SAMPLE_PROFITABILITY: ProfitabilityReportResponse = {
  from: '2026-01',
  to: '2026-12',
  period_months: 12,
  properties: [
    {
      property_id: 'prop-1',
      property_name: 'Residencial Aurora',
      active_units_count: 1,
      received_revenue_cents: 1_200_000,
      gateway_fees_cents: 15_000,
      direct_expenses_cents: 100_000,
      shared_expenses_cents: 50_000,
      total_expenses_cents: 150_000,
      net_profit_cents: 1_035_000,
      estimated_value_cents: 0,
      annualized_yield_percent: null,
      occupancy_rate_percent: 91.5,
      units: [
        {
          unit_id: 'unit-1',
          property_id: 'prop-1',
          property_name: 'Residencial Aurora',
          unit_identifier: 'Kitnet 01',
          unit_status: 'OCCUPIED',
          received_revenue_cents: 1_200_000,
          gateway_fees_cents: 15_000,
          direct_expenses_cents: 100_000,
          allocated_shared_expenses_cents: 50_000,
          total_expenses_cents: 150_000,
          net_profit_cents: 1_035_000,
          estimated_value_cents: 0,
          annualized_yield_percent: null,
          occupancy_rate_percent: 91.5,
        },
      ],
    },
  ],
  totals: {
    active_units_count: 1,
    received_revenue_cents: 1_200_000,
    gateway_fees_cents: 15_000,
    direct_expenses_cents: 100_000,
    shared_expenses_cents: 50_000,
    total_expenses_cents: 150_000,
    net_profit_cents: 1_035_000,
    estimated_value_cents: 0,
    annualized_yield_percent: null,
    occupancy_rate_percent: 91.5,
  },
};

const SAMPLE_DELINQUENCY: DelinquencyReportResponse = {
  as_of_date: '2026-12-06',
  buckets: {
    days_1_15: {
      count: 1,
      principal_cents: 100_000,
      fine_cents: 2_000,
      interest_cents: 500,
      total_due_cents: 102_500,
    },
    days_16_30: {
      count: 0,
      principal_cents: 0,
      fine_cents: 0,
      interest_cents: 0,
      total_due_cents: 0,
    },
    days_31_60: {
      count: 1,
      principal_cents: 150_000,
      fine_cents: 3_000,
      interest_cents: 1_500,
      total_due_cents: 154_500,
    },
    days_61_plus: {
      count: 1,
      principal_cents: 200_000,
      fine_cents: 4_000,
      interest_cents: 6_000,
      total_due_cents: 210_000,
    },
  },
  totals: {
    count: 3,
    principal_cents: 450_000,
    fine_cents: 9_000,
    interest_cents: 8_000,
    total_due_cents: 467_000,
  },
  items: [],
};

const BASE_TAX_SUMMARY: TaxSummaryResponse = {
  year: 2026,
  timezone: 'America/Sao_Paulo',
  cpf_masked: true,
  organization_name: 'Kitnets Paulista',
  organization_document: '12345678000199',
  organization_document_type: 'CNPJ',
  monthly: [
    {
      month: '2026-01',
      month_number: 1,
      receipt_count: 1,
      gross_received_cents: 120_000,
      gateway_fees_cents: 500,
      net_received_cents: 119_500,
    },
  ],
  receipts: [
    {
      invoice_id: 'inv-1',
      paid_date_brt: '2026-01-10',
      paid_at: '2026-01-10T15:00:00Z',
      reference_month: '2026-01',
      property_id: 'prop-1',
      property_name: 'Residencial Aurora',
      unit_id: 'unit-1',
      unit_identifier: 'Kitnet 01',
      tenant_name: 'Maria Silva',
      tenant_cpf: '***.456.789-**',
      payment_method: 'PIX',
      gross_amount_cents: 120_000,
      gateway_fee_cents: 500,
      net_amount_cents: 119_500,
    },
  ],
  totals: {
    receipt_count: 1,
    gross_received_cents: 120_000,
    gateway_fees_cents: 500,
    net_received_cents: 119_500,
  },
};

const SAMPLE_INDICES: ListEconomicIndicesResponse = {
  index_code: 'IPCA',
  months_requested: 12,
  count: 12,
  accumulated_12m_micros: 48_235,
  accumulated_12m_percent: '4.8235%',
  data: [
    {
      reference_month: '2026-11-01',
      rate_micros: 4_500,
      rate_percent: '0.45%',
      source: 'BCB_SGS',
      fetched_at: '2026-12-01T10:00:00Z',
    },
  ],
};

describe('Financial Intelligence report components', () => {
  let httpTesting: HttpTestingController;
  let mockAuthStore: MockAuthStore;

  beforeEach(async () => {
    mockAuthStore = new MockAuthStore();
    await TestBed.configureTestingModule({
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
    httpTesting.verify();
  });

  function setRole(role: UserRole): void {
    mockAuthStore.user.set({
      id: 'user-1',
      name: 'Usuário Teste',
      email: 'teste@kitnets.com.br',
      role,
      organizationId: 'org-1',
      organizationName: 'Kitnets Paulista',
    });
  }

  it('CashflowReportComponent blocks ranges > 24 months client-side with pt-BR warning', () => {
    const fixture = TestBed.createComponent(CashflowReportComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/reports/cashflow')
      .flush({
        from: '2026-01',
        to: '2026-12',
        months: [],
        totals: {
          expected_revenue_cents: 0,
          received_revenue_cents: 0,
          gateway_fees_cents: 0,
          expenses_by_category: {},
          total_expenses_cents: 0,
          net_cash_flow_cents: 0,
          overdue_cents: 0,
        },
      });
    fixture.detectChanges();

    const comp = fixture.componentInstance as unknown as {
      fromMonth: ReturnType<typeof signal<string>>;
      toMonth: ReturnType<typeof signal<string>>;
    };
    comp.fromMonth.set('2024-01');
    comp.toMonth.set('2026-06');
    fixture.detectChanges();

    // No HTTP call should be issued for > 24 months
    httpTesting.expectNone((r) => r.url === '/api/v1/reports/cashflow');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'O período selecionado não pode ultrapassar 24 meses.',
    );
  });

  it('ProfitabilityReportComponent renders null yield fallback with valuation tooltip', () => {
    const fixture = TestBed.createComponent(ProfitabilityReportComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/reports/profitability')
      .flush(SAMPLE_PROFITABILITY);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Residencial Aurora');
    expect(host.textContent).toContain('Kitnet 01');
    const missingYield = host.querySelector('.km-yield-missing');
    expect(missingYield).toBeTruthy();
    expect(missingYield?.getAttribute('aria-label')).toBe(
      'Cadastre o valor estimado para calcular o ROI',
    );
  });

  it('DelinquencyReportComponent renders all 4 aging tiers with principal, fine, interest, and total due', () => {
    const fixture = TestBed.createComponent(DelinquencyReportComponent);
    fixture.detectChanges();

    httpTesting.expectOne((r) => r.url === '/api/v1/reports/delinquency').flush(SAMPLE_DELINQUENCY);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('1 a 15 dias');
    expect(text).toContain('16 a 30 dias');
    expect(text).toContain('31 a 60 dias');
    expect(text).toContain('Mais de 60 dias');
    expect(text).toContain('R$ 1.025,00');
    expect(text).toContain('R$ 2.100,00');
  });

  it('TaxSummaryComponent shows LGPD masked CPF banner when cpf_masked=true and ADMIN audit notice when false', () => {
    const fixture = TestBed.createComponent(TaxSummaryComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/reports/tax-summary')
      .flush({ ...BASE_TAX_SUMMARY, cpf_masked: true });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain(
      'Por conformidade LGPD, o CPF completo dos inquilinos é exibido apenas para administradores.',
    );
    expect(host.textContent).toContain('***.456.789-**');

    const comp = fixture.componentInstance as unknown as { onYearChange(year: number): void };
    comp.onYearChange(2025);
    httpTesting
      .expectOne((r) => r.url === '/api/v1/reports/tax-summary')
      .flush({
        ...BASE_TAX_SUMMARY,
        year: 2025,
        cpf_masked: false,
      });
    fixture.detectChanges();

    expect(host.textContent).toContain('registradas na trilha de auditoria');
  });

  it('EconomicIndicesComponent restricts BCB sync button to ADMIN and handles 429 cleanly in pt-BR', () => {
    setRole('MANAGER');
    const managerFixture = TestBed.createComponent(EconomicIndicesComponent);
    managerFixture.detectChanges();
    httpTesting.expectOne((r) => r.url === '/api/v1/economic-indices').flush(SAMPLE_INDICES);
    managerFixture.detectChanges();

    expect((managerFixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Sincronizar com Banco Central',
    );

    setRole('ADMIN');
    const adminFixture = TestBed.createComponent(EconomicIndicesComponent);
    adminFixture.detectChanges();
    httpTesting.expectOne((r) => r.url === '/api/v1/economic-indices').flush(SAMPLE_INDICES);
    adminFixture.detectChanges();

    const adminHost = adminFixture.nativeElement as HTMLElement;
    expect(adminHost.textContent).toContain('Sincronizar com Banco Central');
    expect(adminHost.textContent).toContain('4,8235%');

    const comp = adminFixture.componentInstance as unknown as { syncFromBcb(): void };
    comp.syncFromBcb();
    const syncReq = httpTesting.expectOne((r) => r.url === '/api/v1/economic-indices/sync');
    syncReq.flush(
      { title: 'Too Many Requests', detail: 'BCB sync rate limit exceeded' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    adminFixture.detectChanges();

    expect(adminHost.textContent).toContain(
      'Muitas tentativas de sincronização com o Banco Central. Aguarde um minuto e tente novamente.',
    );
  });
});
