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
import { ChartData, ChartOptions, TooltipItem } from 'chart.js';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ChartModule } from 'primeng/chart';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import {
  EconomicIndexCode,
  ListEconomicIndicesResponse,
  SyncIndicesReport,
} from '../../core/api/api-types';
import {
  MappedFinancialError,
  mapFinancialError,
  translateSyncSeriesError,
} from '../../core/api/financial-error.util';
import { ThemeStore } from '../../core/theme/theme.store';
import { formatRateStringPtBr, formatYearMonthPtBr } from '../../core/utils/period.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmKpiCardComponent } from '../../shared/components/kpi-card/km-kpi-card.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import { EconomicIndicesService } from './economic-indices.service';

interface OptionItem<T> {
  label: string;
  value: T;
}

@Component({
  selector: 'km-economic-indices',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    ChartModule,
    SelectButtonModule,
    SkeletonModule,
    TableModule,
    HasRoleDirective,
    KmEmptyStateComponent,
    KmKpiCardComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './economic-indices.component.html',
  styleUrl: './economic-indices.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomicIndicesComponent implements OnInit {
  private readonly indicesService = inject(EconomicIndicesService);
  private readonly messageService = inject(MessageService);
  private readonly document = inject(DOCUMENT);
  private readonly themeStore = inject(ThemeStore);

  protected readonly indexOptions: OptionItem<EconomicIndexCode>[] = [
    { label: 'IPCA (IBGE)', value: 'IPCA' },
    { label: 'IGP-M (FGV)', value: 'IGPM' },
  ];

  protected readonly windowOptions: OptionItem<number>[] = [
    { label: '12 meses', value: 12 },
    { label: '24 meses', value: 24 },
  ];

  protected readonly selectedIndex = signal<EconomicIndexCode>('IPCA');
  protected readonly selectedMonths = signal<number>(12);
  protected readonly loading = signal<boolean>(true);
  protected readonly syncing = signal<boolean>(false);
  protected readonly response = signal<ListEconomicIndicesResponse | null>(null);
  protected readonly error = signal<MappedFinancialError | null>(null);
  protected readonly syncError = signal<MappedFinancialError | null>(null);
  protected readonly lastSyncReport = signal<SyncIndicesReport | null>(null);

  protected readonly formatYearMonthPtBr = formatYearMonthPtBr;
  protected readonly formatRateStringPtBr = formatRateStringPtBr;
  protected readonly translateSyncSeriesError = translateSyncSeriesError;

  protected readonly indexDisplayName = computed(() =>
    this.selectedIndex() === 'IGPM' ? 'IGP-M' : 'IPCA',
  );

  protected readonly accumulatedFormatted = computed(() =>
    formatRateStringPtBr(this.response()?.accumulated_12m_percent),
  );

  protected readonly latestPoint = computed(() => {
    const data = this.response()?.data ?? [];
    return data.length > 0 ? data[data.length - 1] : null;
  });

  protected readonly tableRowsDescending = computed(() => {
    const data = this.response()?.data ?? [];
    return [...data].reverse();
  });

  protected readonly chartColors = computed(() => {
    const isDark = this.themeStore.isDark();
    const styles =
      typeof window !== 'undefined' ? window.getComputedStyle(this.document.documentElement) : null;
    const readVar = (name: string, fallback: string): string =>
      styles?.getPropertyValue(name).trim() || fallback;

    return {
      positive: readVar('--km-chart-received', isDark ? '#fafafa' : '#18181b'),
      negative: readVar('--km-status-danger-text', isDark ? '#fca5a5' : '#b91c1c'),
      grid: readVar('--km-chart-grid', isDark ? '#27272a' : '#e2e8f0'),
      axis: readVar('--km-chart-axis', isDark ? '#a1a1aa' : '#64748b'),
      tooltipBg: readVar('--km-chart-tooltip-bg', isDark ? '#27272a' : '#18181b'),
      tooltipBorder: readVar('--km-chart-tooltip-border', isDark ? '#3f3f46' : '#27272a'),
      tooltipText: readVar('--km-chart-tooltip-text', isDark ? '#fafafa' : '#f8fafc'),
    };
  });

  protected readonly chartData = computed<ChartData<'bar'>>(() => {
    const points = this.response()?.data ?? [];
    const colors = this.chartColors();

    return {
      labels: points.map((p) => formatYearMonthPtBr(p.reference_month)),
      datasets: [
        {
          label: `${this.indexDisplayName()} mensal (%)`,
          data: points.map((p) => p.rate_micros / 10_000),
          backgroundColor: points.map((p) =>
            p.rate_micros < 0 ? colors.negative : colors.positive,
          ),
          borderRadius: 5,
          maxBarThickness: 32,
        },
      ],
    };
  });

  protected readonly chartOptions = computed<ChartOptions<'bar'>>(() => {
    const colors = this.chartColors();
    const points = this.response()?.data ?? [];

    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          borderColor: colors.tooltipBorder,
          borderWidth: 1,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx: TooltipItem<'bar'>) => {
              const point = points[ctx.dataIndex];
              return point
                ? ` ${this.indexDisplayName()}: ${formatRateStringPtBr(point.rate_percent)}`
                : '';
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
          border: { display: false },
          grid: { color: colors.grid },
          ticks: {
            color: colors.axis,
            font: { size: 12 },
            callback: (val: string | number) => {
              const num = typeof val === 'number' ? val : Number(val);
              return Number.isFinite(num) ? `${num.toFixed(2).replace('.', ',')}%` : '0%';
            },
          },
        },
      },
    };
  });

  ngOnInit(): void {
    this.loadIndices();
  }

  protected onIndexChange(next: EconomicIndexCode): void {
    this.selectedIndex.set(next);
    this.loadIndices();
  }

  protected onWindowChange(months: number): void {
    this.selectedMonths.set(months);
    this.loadIndices();
  }

  protected loadIndices(): void {
    this.loading.set(true);
    this.error.set(null);

    this.indicesService
      .listIndices(this.selectedIndex(), this.selectedMonths())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.response.set(data),
        error: (err: unknown) => {
          this.response.set(null);
          this.error.set(mapFinancialError(err, 'economic-indices'));
        },
      });
  }

  protected syncFromBcb(): void {
    if (this.syncing()) {
      return;
    }

    this.syncing.set(true);
    this.syncError.set(null);

    this.indicesService
      .syncIndices(24)
      .pipe(finalize(() => this.syncing.set(false)))
      .subscribe({
        next: (report) => {
          this.lastSyncReport.set(report);
          if (report.error_count === 0) {
            this.messageService.add({
              severity: 'success',
              summary: 'Índices sincronizados',
              detail: `${report.total_upserted} observação(ões) atualizada(s) junto ao Banco Central.`,
              life: 5000,
            });
          } else {
            this.messageService.add({
              severity: 'warn',
              summary: 'Sincronização concluída com avisos',
              detail: `${report.total_upserted} registro(s) atualizado(s), porém ${report.error_count} série(s) retornaram erro.`,
              life: 6000,
            });
          }
          this.loadIndices();
        },
        error: (err: unknown) => {
          const mapped = mapFinancialError(err, 'economic-indices');
          this.syncError.set(mapped);
          this.messageService.add({
            severity: mapped.status === 429 ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
            life: 6000,
          });
        },
      });
  }
}
