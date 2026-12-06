import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChartData, ChartOptions, TooltipItem } from 'chart.js';
import { ButtonModule } from 'primeng/button';
import { ChartModule } from 'primeng/chart';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { CashflowReportResponse } from '../../core/api/api-types';
import { MappedFinancialError, mapFinancialError } from '../../core/api/financial-error.util';
import { ThemeStore } from '../../core/theme/theme.store';
import { formatCentsToBrl } from '../../core/utils/money.util';
import {
  formatYearMonthPtBr,
  getCurrentYearRange,
  getTrailingMonthRange,
  validateReportMonthRange,
} from '../../core/utils/period.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmKpiCardComponent } from '../../shared/components/kpi-card/km-kpi-card.component';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { ReportsFilterStore } from './reports-filter.store';
import { ReportsService, reportCategoryLabel } from './reports.service';

interface CategoryBreakdownRow {
  key: string;
  label: string;
  amountCents: number;
}

@Component({
  selector: 'km-cashflow-report',
  imports: [
    FormsModule,
    ButtonModule,
    ChartModule,
    InputTextModule,
    SkeletonModule,
    TableModule,
    CentsToBrlPipe,
    KmEmptyStateComponent,
    KmKpiCardComponent,
  ],
  templateUrl: './cashflow-report.component.html',
  styleUrl: './cashflow-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashflowReportComponent {
  private readonly reportsService = inject(ReportsService);
  private readonly filterStore = inject(ReportsFilterStore);
  private readonly document = inject(DOCUMENT);
  private readonly themeStore = inject(ThemeStore);

  private readonly defaultRange = getTrailingMonthRange(12);

  protected readonly fromMonth = signal<string>(this.defaultRange.from);
  protected readonly toMonth = signal<string>(this.defaultRange.to);
  protected readonly loading = signal<boolean>(true);
  protected readonly report = signal<CashflowReportResponse | null>(null);
  protected readonly error = signal<MappedFinancialError | null>(null);

  protected readonly formatYearMonthPtBr = formatYearMonthPtBr;

  protected readonly rangeValidationError = computed(() =>
    validateReportMonthRange(this.fromMonth(), this.toMonth(), 24),
  );

  protected readonly categoryBreakdown = computed<CategoryBreakdownRow[]>(() => {
    const totals = this.report()?.totals;
    if (!totals?.expenses_by_category) {
      return [];
    }
    return Object.entries(totals.expenses_by_category)
      .filter(([, amount]) => amount > 0)
      .map(([key, amountCents]) => ({
        key,
        label: reportCategoryLabel(key),
        amountCents,
      }))
      .sort((a, b) => b.amountCents - a.amountCents);
  });

  protected readonly kpiExpectedFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.expected_revenue_cents ?? 0),
  );
  protected readonly kpiReceivedFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.received_revenue_cents ?? 0),
  );
  protected readonly kpiFeesFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.gateway_fees_cents ?? 0),
  );
  protected readonly kpiExpensesFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.total_expenses_cents ?? 0),
  );
  protected readonly kpiNetCents = computed(() => this.report()?.totals.net_cash_flow_cents ?? 0);
  protected readonly kpiNetFormatted = computed(() => formatCentsToBrl(this.kpiNetCents()));
  protected readonly kpiOverdueFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.overdue_cents ?? 0),
  );

  protected readonly chartColors = computed(() => {
    const isDark = this.themeStore.isDark();
    const styles =
      typeof window !== 'undefined' ? window.getComputedStyle(this.document.documentElement) : null;
    const readVar = (name: string, fallback: string): string =>
      styles?.getPropertyValue(name).trim() || fallback;

    return {
      received: readVar('--km-chart-received', isDark ? '#fafafa' : '#18181b'),
      expenses: readVar('--km-chart-expenses', isDark ? '#52525b' : '#cbd5e1'),
      overdue: readVar('--km-status-danger-text', isDark ? '#fca5a5' : '#b91c1c'),
      net: readVar('--km-status-success-text', isDark ? '#6ee7b7' : '#047857'),
      grid: readVar('--km-chart-grid', isDark ? '#27272a' : '#e2e8f0'),
      axis: readVar('--km-chart-axis', isDark ? '#a1a1aa' : '#64748b'),
      tooltipBg: readVar('--km-chart-tooltip-bg', isDark ? '#27272a' : '#18181b'),
      tooltipBorder: readVar('--km-chart-tooltip-border', isDark ? '#3f3f46' : '#27272a'),
      tooltipText: readVar('--km-chart-tooltip-text', isDark ? '#fafafa' : '#f8fafc'),
    };
  });

  protected readonly chartData = computed<ChartData<'bar'>>(() => {
    const months = this.report()?.months ?? [];
    const colors = this.chartColors();

    return {
      labels: months.map((m) => formatYearMonthPtBr(m.reference_month)),
      datasets: [
        {
          label: 'Receita Recebida',
          data: months.map((m) => m.received_revenue_cents / 100),
          backgroundColor: colors.received,
          borderRadius: 5,
          maxBarThickness: 28,
        },
        {
          label: 'Despesas Totais',
          data: months.map((m) => m.total_expenses_cents / 100),
          backgroundColor: colors.expenses,
          borderRadius: 5,
          maxBarThickness: 28,
        },
        {
          label: 'Inadimplência',
          data: months.map((m) => m.overdue_cents / 100),
          backgroundColor: colors.overdue,
          borderRadius: 5,
          maxBarThickness: 28,
        },
      ],
    };
  });

  protected readonly chartOptions = computed<ChartOptions<'bar'>>(() => {
    const colors = this.chartColors();
    const months = this.report()?.months ?? [];

    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: colors.axis },
        },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          borderColor: colors.tooltipBorder,
          borderWidth: 1,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            label: (ctx: TooltipItem<'bar'>) => {
              const row = months[ctx.dataIndex];
              if (!row) {
                return `${ctx.dataset.label ?? ''}: R$ 0,00`;
              }
              const centsByIndex = [
                row.received_revenue_cents,
                row.total_expenses_cents,
                row.overdue_cents,
              ];
              return ` ${ctx.dataset.label ?? ''}: ${formatCentsToBrl(centsByIndex[ctx.datasetIndex] ?? 0)}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: colors.axis, font: { size: 12 } },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: colors.grid },
          ticks: {
            color: colors.axis,
            font: { size: 12 },
            callback: (val: string | number) => {
              const num = typeof val === 'number' ? val : Number(val);
              return Number.isFinite(num)
                ? formatCentsToBrl(Math.round(num * 100)).replace(/,00$/, '')
                : 'R$ 0';
            },
          },
        },
      },
    };
  });

  constructor() {
    effect(() => {
      const propertyId = this.filterStore.selectedPropertyId();
      const from = this.fromMonth();
      const to = this.toMonth();
      if (validateReportMonthRange(from, to, 24) !== null) {
        return;
      }
      this.fetchReport(from, to, propertyId);
    });
  }

  protected applyPreset(preset: '6m' | '12m' | 'ytd'): void {
    const range =
      preset === '6m'
        ? getTrailingMonthRange(6)
        : preset === '12m'
          ? getTrailingMonthRange(12)
          : getCurrentYearRange();
    this.fromMonth.set(range.from);
    this.toMonth.set(range.to);
  }

  protected reload(): void {
    if (this.rangeValidationError()) {
      return;
    }
    this.fetchReport(this.fromMonth(), this.toMonth(), this.filterStore.selectedPropertyId());
  }

  private fetchReport(from: string, to: string, propertyId: string | null): void {
    this.loading.set(true);
    this.error.set(null);

    this.reportsService
      .getCashflow(from, to, propertyId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.report.set(data),
        error: (err: unknown) => {
          this.report.set(null);
          this.error.set(mapFinancialError(err, 'reports'));
        },
      });
  }
}
