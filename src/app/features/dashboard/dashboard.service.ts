import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, tap } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  DashboardSummaryResponse,
  ExpenseResponse,
  InvoiceResponse,
  ListExpensesResponse,
  ListInvoicesResponse,
  ListTenantsResponse,
  ListUnitsResponse,
  PortfolioImportReport,
  UnitMetrics,
} from '../../core/api/api-types';
import { DashboardAlertsStore } from '../../core/state/dashboard-alerts.store';

export type DashboardPeriod = 'monthly' | 'quarterly' | 'annual';

export interface DashboardInvoiceRow {
  id: string;
  leaseId: string;
  unitLabel: string;
  tenantName: string;
  referenceMonth: string;
  dueDate: string;
  status: InvoiceResponse['status'];
  amountCents: number;
}

export interface DashboardDataSnapshot {
  summary: DashboardSummaryResponse;
  invoices: readonly InvoiceResponse[];
  expenses: readonly ExpenseResponse[];
  recentInvoiceRows: readonly DashboardInvoiceRow[];
}

export interface FinancialChartBucket {
  key: string;
  label: string;
  monthFilter: string;
  receivedCents: number;
  pendingOverdueCents: number;
  expensesCents: number;
}

export interface UnitDistributionRow {
  key: 'occupied' | 'available' | 'notice_period' | 'reserved' | 'maintenance';
  label: string;
  count: number;
  percent: number;
  color: string;
  tone: 'info' | 'success' | 'neutral' | 'warning';
}

const SHORT_MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

function parseIsoDateYearMonth(dateStr: string | null | undefined): { year: number; month: number } | null {
  if (!dateStr) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})/.exec(dateStr.trim());
  if (!match) {
    return null;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  return { year, month };
}

function formatYearMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

function getAnchorYearMonth(referenceMonth: string | null | undefined): { year: number; month: number } {
  const parsed = parseIsoDateYearMonth(referenceMonth);
  if (parsed) {
    return parsed;
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/**
 * Computes integer percentage (0..100) safely without ever producing NaN or Infinity.
 */
export function computeSafePercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Math.max(0, Math.round((numerator / denominator) * 100));
}

/**
 * Builds chronological financial buckets strictly using integer cents from
 * OpenAPI invoice and expense lists for the active period (`Mensal`, `Trimestral`, `Anual`).
 */
export function buildFinancialChartBuckets(
  invoices: readonly InvoiceResponse[],
  expenses: readonly ExpenseResponse[],
  period: DashboardPeriod,
  referenceMonth?: string | null
): readonly FinancialChartBucket[] {
  const anchor = getAnchorYearMonth(referenceMonth);

  if (period === 'quarterly') {
    const currentQuarterIndex = Math.floor((anchor.month - 1) / 3);
    const buckets: FinancialChartBucket[] = [];
    const keyMap = new Map<string, FinancialChartBucket>();

    for (let offset = -3; offset <= 0; offset++) {
      const totalQuarters = anchor.year * 4 + currentQuarterIndex + offset;
      const year = Math.floor(totalQuarters / 4);
      const qIndex = ((totalQuarters % 4) + 4) % 4;
      const quarterNumber = qIndex + 1;
      const startMonth = qIndex * 3 + 1;
      const key = `${year}-Q${quarterNumber}`;
      const bucket: FinancialChartBucket = {
        key,
        label: `${quarterNumber}T/${String(year).slice(-2)}`,
        monthFilter: formatYearMonth(year, startMonth),
        receivedCents: 0,
        pendingOverdueCents: 0,
        expensesCents: 0,
      };
      buckets.push(bucket);
      keyMap.set(key, bucket);
    }

    for (const inv of invoices) {
      if (inv.status === 'CANCELED') {
        continue;
      }
      const ym = parseIsoDateYearMonth(inv.reference_month);
      if (!ym) {
        continue;
      }
      const q = Math.floor((ym.month - 1) / 3) + 1;
      const bucket = keyMap.get(`${ym.year}-Q${q}`);
      if (!bucket) {
        continue;
      }
      if (inv.status === 'PAID') {
        bucket.receivedCents += inv.paid_amount_cents > 0 ? inv.paid_amount_cents : inv.total_due_cents;
      } else {
        bucket.pendingOverdueCents += inv.total_due_cents;
      }
    }

    for (const exp of expenses) {
      const ym = parseIsoDateYearMonth(exp.expense_date);
      if (!ym) {
        continue;
      }
      const q = Math.floor((ym.month - 1) / 3) + 1;
      const bucket = keyMap.get(`${ym.year}-Q${q}`);
      if (bucket) {
        bucket.expensesCents += exp.amount_cents;
      }
    }

    return buckets;
  }

  const monthCount = period === 'annual' ? 12 : 6;
  const buckets: FinancialChartBucket[] = [];
  const keyMap = new Map<string, FinancialChartBucket>();

  for (let offset = -(monthCount - 1); offset <= 0; offset++) {
    const { year, month } = addMonths(anchor.year, anchor.month, offset);
    const key = formatYearMonth(year, month);
    const bucket: FinancialChartBucket = {
      key,
      label: `${SHORT_MONTHS_PT[month - 1]}/${String(year).slice(-2)}`,
      monthFilter: key,
      receivedCents: 0,
      pendingOverdueCents: 0,
      expensesCents: 0,
    };
    buckets.push(bucket);
    keyMap.set(key, bucket);
  }

  for (const inv of invoices) {
    if (inv.status === 'CANCELED') {
      continue;
    }
    const ym = parseIsoDateYearMonth(inv.reference_month);
    if (!ym) {
      continue;
    }
    const bucket = keyMap.get(formatYearMonth(ym.year, ym.month));
    if (!bucket) {
      continue;
    }
    if (inv.status === 'PAID') {
      bucket.receivedCents += inv.paid_amount_cents > 0 ? inv.paid_amount_cents : inv.total_due_cents;
    } else {
      bucket.pendingOverdueCents += inv.total_due_cents;
    }
  }

  for (const exp of expenses) {
    const ym = parseIsoDateYearMonth(exp.expense_date);
    if (!ym) {
      continue;
    }
    const bucket = keyMap.get(formatYearMonth(ym.year, ym.month));
    if (bucket) {
      bucket.expensesCents += exp.amount_cents;
    }
  }

  return buckets;
}

export function buildUnitDistribution(units: UnitMetrics): readonly UnitDistributionRow[] {
  const total = units.total;
  return [
    {
      key: 'occupied',
      label: 'Ocupadas',
      count: units.occupied,
      percent: computeSafePercent(units.occupied, total),
      color: 'var(--km-chart-received)',
      tone: 'info',
    },
    {
      key: 'available',
      label: 'Disponíveis',
      count: units.available,
      percent: computeSafePercent(units.available, total),
      color: '#10b981',
      tone: 'success',
    },
    {
      key: 'notice_period',
      label: 'Aviso prévio',
      count: units.notice_period ?? 0,
      percent: computeSafePercent(units.notice_period ?? 0, total),
      color: '#f97316',
      tone: 'warning',
    },
    {
      key: 'reserved',
      label: 'Reservadas',
      count: units.reserved,
      percent: computeSafePercent(units.reserved, total),
      color: '#64748b',
      tone: 'neutral',
    },
    {
      key: 'maintenance',
      label: 'Em Manutenção',
      count: units.maintenance,
      percent: computeSafePercent(units.maintenance, total),
      color: '#f59e0b',
      tone: 'warning',
    },
  ];
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly api = inject(ApiClientService);
  private readonly alertsStore = inject(DashboardAlertsStore);

  importPortfolioCsv(file: File, dryRun: boolean): Observable<PortfolioImportReport> {
    const formData = new FormData();
    formData.append('file', file);
    return this.api.post<PortfolioImportReport>('/imports/portfolio', formData, {
      params: { dry_run: dryRun },
    });
  }

  loadDashboardData(): Observable<DashboardDataSnapshot> {
    const today = new Date();
    const fromDate = new Date(today.getFullYear(), today.getMonth() - 11, 1);
    const fromIso = `${fromDate.getFullYear()}-${String(fromDate.getMonth() + 1).padStart(2, '0')}-01`;

    return forkJoin({
      summary: this.api.get<DashboardSummaryResponse>('/dashboard/summary'),
      invoicesRes: this.api
        .get<ListInvoicesResponse>('/invoices', { params: { limit: 100, offset: 0 } })
        .pipe(catchError(() => of<ListInvoicesResponse>({ data: [], limit: 100, offset: 0 }))),
      expensesRes: this.api
        .get<ListExpensesResponse>('/expenses', {
          params: { from: fromIso, limit: 100, offset: 0 },
        })
        .pipe(catchError(() => of<ListExpensesResponse>({ data: [], limit: 100, offset: 0 }))),
      unitsRes: this.api
        .get<ListUnitsResponse>('/units', { params: { limit: 100, offset: 0 } })
        .pipe(catchError(() => of<ListUnitsResponse>({ data: [], limit: 100, offset: 0 }))),
      tenantsRes: this.api
        .get<ListTenantsResponse>('/tenants', { params: { limit: 100, offset: 0 } })
        .pipe(catchError(() => of<ListTenantsResponse>({ data: [], limit: 100, offset: 0 }))),
    }).pipe(
      tap(({ summary }) => this.alertsStore.setAlerts(summary.alerts)),
      map(({ summary, invoicesRes, expensesRes, unitsRes, tenantsRes }) => {
        const unitNameById = new Map<string, string>();
        for (const unit of unitsRes.data) {
          unitNameById.set(unit.id, unit.identifier);
        }

        const tenantNameById = new Map<string, string>();
        for (const tenant of tenantsRes.data) {
          tenantNameById.set(tenant.id, tenant.full_name);
        }

        // Enrich lookup maps with any alerts metadata as an additional source.
        for (const alert of [
          ...summary.alerts.expiring_leases,
          ...summary.alerts.readjustment_due_leases,
        ]) {
          unitNameById.set(alert.unit_id, alert.unit_identifier);
          tenantNameById.set(alert.tenant_id, alert.tenant_name);
        }
        for (const alert of summary.alerts.upcoming_due_invoices) {
          unitNameById.set(alert.unit_id, alert.unit_identifier);
          tenantNameById.set(alert.tenant_id, alert.tenant_name);
        }

        const sortedInvoices = [...invoicesRes.data].sort((a, b) =>
          b.due_date.localeCompare(a.due_date)
        );

        const recentInvoiceRows: DashboardInvoiceRow[] = sortedInvoices.map((inv) => ({
          id: inv.id,
          leaseId: inv.lease_id,
          unitLabel: unitNameById.get(inv.unit_id) ?? `Unidade ${inv.unit_id.slice(0, 6)}`,
          tenantName: tenantNameById.get(inv.tenant_id) ?? 'Inquilino',
          referenceMonth: inv.reference_month,
          dueDate: inv.due_date,
          status: inv.status,
          amountCents: inv.status === 'PAID' && inv.paid_amount_cents > 0 ? inv.paid_amount_cents : inv.total_due_cents,
        }));

        return {
          summary,
          invoices: sortedInvoices,
          expenses: expensesRes.data,
          recentInvoiceRows,
        };
      })
    );
  }
}
