import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ChartData, ChartOptions, TooltipItem } from 'chart.js';
import { ButtonModule } from 'primeng/button';
import { ChartModule } from 'primeng/chart';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { ThemeStore } from '../../core/theme/theme.store';
import { AuthStore } from '../../core/auth/auth.store';
import { formatCentsToBrl } from '../../core/utils/money.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmKpiCardComponent } from '../../shared/components/kpi-card/km-kpi-card.component';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';
import {
  KmSegmentedBarComponent,
  KmSegmentedBarItem,
} from '../../shared/components/segmented-bar/km-segmented-bar.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { ImportPortfolioDialogComponent } from './import-portfolio-dialog.component';
import {
  DashboardDataSnapshot,
  DashboardInvoiceRow,
  DashboardPeriod,
  DashboardService,
  buildFinancialChartBuckets,
  buildUnitDistribution,
  computeSafePercent,
} from './dashboard.service';

interface PeriodOption {
  label: string;
  value: DashboardPeriod;
}

type SeriesKey = 'received' | 'pending' | 'expenses';

interface LegendSeriesItem {
  key: SeriesKey;
  label: string;
  color: string;
}

@Component({
  selector: 'km-dashboard',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    ChartModule,
    ProgressBarModule,
    SelectButtonModule,
    SkeletonModule,
    TableModule,
    HasRoleDirective,
    CentsToBrlPipe,
    KmPageHeaderComponent,
    KmKpiCardComponent,
    KmStatusPillComponent,
    KmEmptyStateComponent,
    KmSegmentedBarComponent,
    ImportPortfolioDialogComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly themeStore = inject(ThemeStore);

  protected readonly loading = signal<boolean>(true);
  protected readonly snapshot = signal<DashboardDataSnapshot | null>(null);
  protected readonly period = signal<DashboardPeriod>('monthly');
  protected readonly hiddenSeries = signal<ReadonlySet<SeriesKey>>(new Set());
  protected readonly importDialogVisible = signal(false);
  protected readonly onboardingDismissed = signal<boolean>(false);

  protected readonly onboarding = computed(() => this.summary()?.onboarding ?? null);
  protected readonly showOnboarding = computed(() => {
    if (this.onboardingDismissed()) {
      return false;
    }
    const ob = this.onboarding();
    return Boolean(ob && ob.completed_steps < ob.total_steps);
  });
  protected readonly onboardingPercent = computed(() => {
    const ob = this.onboarding();
    if (!ob || ob.total_steps <= 0) {
      return 0;
    }
    return Math.round((ob.completed_steps / ob.total_steps) * 100);
  });
  protected readonly onboardingSteps = computed(() => {
    const ob = this.onboarding();
    return [
      {
        key: 'property',
        label: 'Cadastrar empreendimento e unidade',
        done: Boolean(ob?.has_property && ob?.has_unit),
        route: '/properties',
      },
      {
        key: 'tenant',
        label: 'Cadastrar primeiro inquilino',
        done: Boolean(ob?.has_tenant),
        route: '/tenants',
      },
      {
        key: 'lease',
        label: 'Criar primeiro contrato',
        done: Boolean(ob?.has_lease),
        route: '/leases',
      },
      {
        key: 'gateway',
        label: 'Conectar Pix/Boleto automático',
        done: Boolean(ob?.has_payment_gateway),
        route: '/settings/payments',
      },
      {
        key: 'billing',
        label: 'Emitir fatura ou assinatura',
        done: Boolean(ob?.has_invoice || ob?.has_signature),
        route: '/billing/invoices',
      },
    ];
  });

  protected readonly periodOptions: PeriodOption[] = [
    { label: 'Mensal', value: 'monthly' },
    { label: 'Trimestral', value: 'quarterly' },
    { label: 'Anual', value: 'annual' },
  ];

  protected readonly periodSubtitle = computed(() => {
    switch (this.period()) {
      case 'quarterly':
        return 'Consolidado dos últimos 4 trimestres';
      case 'annual':
        return 'Consolidado dos últimos 12 meses';
      default:
        return 'Consolidado dos últimos 6 meses';
    }
  });

  protected readonly summary = computed(() => this.snapshot()?.summary ?? null);

  protected readonly isEmptyPortfolio = computed(() => {
    const data = this.snapshot();
    if (!data) {
      return false;
    }
    return (
      data.summary.units.total === 0 &&
      data.invoices.length === 0 &&
      data.expenses.length === 0
    );
  });

  // KPI derived values (zero NaN% guaranteed)
  protected readonly receivedRevenueFormatted = computed(() =>
    formatCentsToBrl(this.summary()?.financials.received_revenue_cents ?? 0)
  );

  protected readonly collectedPercent = computed(() => {
    const fin = this.summary()?.financials;
    return computeSafePercent(fin?.received_revenue_cents ?? 0, fin?.expected_revenue_cents ?? 0);
  });

  protected readonly netCashFlowCents = computed(
    () => this.summary()?.financials.net_cash_flow_cents ?? 0
  );

  protected readonly netCashFlowFormatted = computed(() =>
    formatCentsToBrl(this.netCashFlowCents())
  );

  protected readonly occupancyPercent = computed(() => {
    const units = this.summary()?.units;
    if (!units || units.total <= 0 || !Number.isFinite(units.occupancy_rate_percent)) {
      return 0;
    }
    return Math.round(units.occupancy_rate_percent);
  });

  protected readonly occupancyRatioLabel = computed(() => {
    const units = this.summary()?.units;
    return `${units?.occupied ?? 0}/${units?.total ?? 0} unidades`;
  });

  protected readonly overdueCents = computed(
    () => this.summary()?.financials.overdue_total_cents ?? 0
  );

  protected readonly overdueFormatted = computed(() => formatCentsToBrl(this.overdueCents()));

  // Recent Invoices
  protected readonly recentInvoices = computed<DashboardInvoiceRow[]>(() => [
    ...(this.snapshot()?.recentInvoiceRows ?? []),
  ]);

  protected readonly pendingInvoicesCount = computed(
    () =>
      this.recentInvoices().filter((row) => row.status === 'PENDING' || row.status === 'OVERDUE')
        .length
  );

  // Unit Distribution
  protected readonly unitDistribution = computed(() => {
    const units = this.summary()?.units ?? {
      total: 0,
      available: 0,
      occupied: 0,
      notice_period: 0,
      maintenance: 0,
      reserved: 0,
      occupancy_rate_percent: 0,
    };
    return buildUnitDistribution(units);
  });

  protected readonly unitBarSegments = computed<readonly KmSegmentedBarItem[]>(() =>
    this.unitDistribution().map((row) => ({
      label: row.label,
      value: row.count,
      color: row.color,
    }))
  );

  // Chart Palette & Buckets
  protected readonly chartColors = computed(() => {
    const isDark = this.themeStore.isDark();
    const styles =
      typeof window !== 'undefined'
        ? window.getComputedStyle(this.document.documentElement)
        : null;
    const readVar = (name: string, fallback: string): string =>
      styles?.getPropertyValue(name).trim() || fallback;

    return {
      received: readVar('--km-chart-received', isDark ? '#fafafa' : '#18181b'),
      pending: readVar('--km-chart-pending', isDark ? '#7aa0ab' : '#5f7a82'),
      expenses: readVar('--km-chart-expenses', isDark ? '#52525b' : '#cbd5e1'),
      grid: readVar('--km-chart-grid', isDark ? '#27272a' : '#e2e8f0'),
      axis: readVar('--km-chart-axis', isDark ? '#a1a1aa' : '#64748b'),
      tooltipBg: readVar('--km-chart-tooltip-bg', isDark ? '#27272a' : '#18181b'),
      tooltipBorder: readVar('--km-chart-tooltip-border', isDark ? '#3f3f46' : '#27272a'),
      tooltipText: readVar('--km-chart-tooltip-text', isDark ? '#fafafa' : '#f8fafc'),
    };
  });

  protected readonly legendItems = computed<readonly LegendSeriesItem[]>(() => {
    const colors = this.chartColors();
    return [
      { key: 'received', label: 'Recebido', color: colors.received },
      { key: 'pending', label: 'Pendente / Atrasado', color: colors.pending },
      { key: 'expenses', label: 'Despesas', color: colors.expenses },
    ];
  });

  protected readonly chartBuckets = computed(() => {
    const data = this.snapshot();
    if (!data) {
      return [];
    }
    return buildFinancialChartBuckets(
      data.invoices,
      data.expenses,
      this.period(),
      data.summary.financials.reference_month
    );
  });

  protected readonly chartData = computed<ChartData<'bar'>>(() => {
    const buckets = this.chartBuckets();
    const colors = this.chartColors();
    const hidden = this.hiddenSeries();

    return {
      labels: buckets.map((bucket) => bucket.label),
      datasets: [
        {
          label: 'Recebido',
          data: buckets.map((bucket) => bucket.receivedCents / 100),
          backgroundColor: colors.received,
          borderRadius: 6,
          borderSkipped: false,
          maxBarThickness: 36,
          hidden: hidden.has('received'),
        },
        {
          label: 'Pendente / Atrasado',
          data: buckets.map((bucket) => bucket.pendingOverdueCents / 100),
          backgroundColor: colors.pending,
          borderRadius: 6,
          borderSkipped: false,
          maxBarThickness: 36,
          hidden: hidden.has('pending'),
        },
        {
          label: 'Despesas',
          data: buckets.map((bucket) => bucket.expensesCents / 100),
          backgroundColor: colors.expenses,
          borderRadius: 6,
          borderSkipped: false,
          maxBarThickness: 36,
          hidden: hidden.has('expenses'),
        },
      ],
    };
  });

  protected readonly chartOptions = computed<ChartOptions<'bar'>>(() => {
    const colors = this.chartColors();
    const buckets = this.chartBuckets();

    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          borderColor: colors.tooltipBorder,
          borderWidth: 1,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          padding: 12,
          cornerRadius: 8,
          displayColors: true,
          callbacks: {
            label: (ctx: TooltipItem<'bar'>) => {
              const bucket = buckets[ctx.dataIndex];
              if (!bucket) {
                return `${ctx.dataset.label ?? ''}: R$ 0,00`;
              }
              const centsByDataset = [
                bucket.receivedCents,
                bucket.pendingOverdueCents,
                bucket.expensesCents,
              ];
              const exactCents = centsByDataset[ctx.datasetIndex] ?? 0;
              return ` ${ctx.dataset.label ?? ''}: ${formatCentsToBrl(exactCents)}`;
            },
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          grid: {
            display: false,
          },
          border: {
            display: false,
          },
          ticks: {
            color: colors.axis,
            font: {
              size: 12,
            },
          },
        },
        y: {
          stacked: true,
          beginAtZero: true,
          border: {
            display: false,
          },
          grid: {
            color: colors.grid,
          },
          ticks: {
            color: colors.axis,
            font: {
              size: 12,
            },
            callback: (value: string | number) => {
              const numeric = typeof value === 'number' ? value : Number(value);
              if (!Number.isFinite(numeric)) {
                return 'R$ 0';
              }
              return formatCentsToBrl(Math.round(numeric * 100)).replace(/,00$/, '');
            },
          },
        },
      },
    };
  });

  ngOnInit(): void {
    this.onboardingDismissed.set(this.readOnboardingDismissed());
    this.loadData();
  }

  protected dismissOnboarding(): void {
    this.onboardingDismissed.set(true);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(this.onboardingDismissStorageKey(), '1');
      }
    } catch {
      // Ignore storage errors (private browsing / quota restrictions).
    }
  }

  private onboardingDismissStorageKey(): string {
    const orgId = this.authStore.user()?.organizationId;
    return orgId ? `km_onboarding_dismissed_${orgId}` : 'km_onboarding_dismissed';
  }

  private readOnboardingDismissed(): boolean {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(this.onboardingDismissStorageKey()) === '1';
      }
    } catch {
      return false;
    }
    return false;
  }

  protected loadData(): void {
    this.loading.set(true);
    this.dashboardService
      .loadDashboardData()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.snapshot.set(data),
        error: () => {
          // Error toast is handled by errorInterceptor; keep existing state safe.
        },
      });
  }

  protected onPeriodChange(nextPeriod: DashboardPeriod): void {
    this.period.set(nextPeriod);
  }

  protected toggleSeries(key: SeriesKey): void {
    this.hiddenSeries.update((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  protected isSeriesHidden(key: SeriesKey): boolean {
    return this.hiddenSeries().has(key);
  }

  protected onChartSelect(event: { element?: unknown }): void {
    const element = event?.element;
    const index =
      typeof element === 'object' && element !== null && 'index' in element
        ? (element as { index?: unknown }).index
        : undefined;
    if (typeof index !== 'number') {
      return;
    }
    const bucket = this.chartBuckets()[index];
    if (!bucket) {
      return;
    }
    void this.router.navigate(['/billing/invoices'], {
      queryParams: { month: bucket.monthFilter },
    });
  }

  protected openInvoice(row: DashboardInvoiceRow): void {
    void this.router.navigate(['/billing/invoices'], {
      queryParams: { invoiceId: row.id },
    });
  }

  protected goToNewLease(): void {
    void this.router.navigate(['/leases'], { queryParams: { action: 'new' } });
  }

  protected goToProperties(): void {
    void this.router.navigateByUrl('/properties');
  }
}
