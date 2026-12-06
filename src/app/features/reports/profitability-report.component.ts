import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { finalize } from 'rxjs';
import { ProfitabilityReportResponse } from '../../core/api/api-types';
import { MappedFinancialError, mapFinancialError } from '../../core/api/financial-error.util';
import { formatCentsToBrl } from '../../core/utils/money.util';
import {
  formatPercentPtBr,
  getCurrentYearRange,
  getTrailingMonthRange,
  validateReportMonthRange,
} from '../../core/utils/period.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmKpiCardComponent } from '../../shared/components/kpi-card/km-kpi-card.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { ReportsFilterStore } from './reports-filter.store';
import { ReportsService } from './reports.service';

@Component({
  selector: 'km-profitability-report',
  imports: [
    FormsModule,
    ButtonModule,
    InputTextModule,
    SkeletonModule,
    TableModule,
    TooltipModule,
    CentsToBrlPipe,
    KmEmptyStateComponent,
    KmKpiCardComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './profitability-report.component.html',
  styleUrl: './profitability-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfitabilityReportComponent {
  private readonly reportsService = inject(ReportsService);
  private readonly filterStore = inject(ReportsFilterStore);

  private readonly defaultRange = getTrailingMonthRange(12);

  protected readonly fromMonth = signal<string>(this.defaultRange.from);
  protected readonly toMonth = signal<string>(this.defaultRange.to);
  protected readonly loading = signal<boolean>(true);
  protected readonly report = signal<ProfitabilityReportResponse | null>(null);
  protected readonly error = signal<MappedFinancialError | null>(null);
  protected readonly expandedPropertyIds = signal<ReadonlySet<string>>(new Set());

  protected readonly formatPercentPtBr = formatPercentPtBr;
  protected readonly missingValuationTooltip = 'Cadastre o valor estimado para calcular o ROI';

  protected readonly rangeValidationError = computed(() =>
    validateReportMonthRange(this.fromMonth(), this.toMonth(), 24),
  );

  protected readonly kpiReceivedFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.received_revenue_cents ?? 0),
  );
  protected readonly kpiExpensesFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.total_expenses_cents ?? 0),
  );
  protected readonly kpiNetProfitCents = computed(
    () => this.report()?.totals.net_profit_cents ?? 0,
  );
  protected readonly kpiNetProfitFormatted = computed(() =>
    formatCentsToBrl(this.kpiNetProfitCents()),
  );
  protected readonly kpiValuationFormatted = computed(() => {
    const val = this.report()?.totals.estimated_value_cents ?? 0;
    return val > 0 ? formatCentsToBrl(val) : 'Não informado';
  });
  protected readonly kpiYieldFormatted = computed(() =>
    formatPercentPtBr(this.report()?.totals.annualized_yield_percent),
  );
  protected readonly kpiOccupancyFormatted = computed(() =>
    formatPercentPtBr(this.report()?.totals.occupancy_rate_percent, 1),
  );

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

  protected togglePropertyExpanded(propertyId: string): void {
    this.expandedPropertyIds.update((current) => {
      const next = new Set(current);
      if (next.has(propertyId)) {
        next.delete(propertyId);
      } else {
        next.add(propertyId);
      }
      return next;
    });
  }

  protected isPropertyExpanded(propertyId: string): boolean {
    return this.expandedPropertyIds().has(propertyId);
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
      .getProfitability(from, to, propertyId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => {
          this.report.set(data);
          // Auto-expand first property when only 1 property is returned
          if (data.properties.length === 1) {
            this.expandedPropertyIds.set(new Set([data.properties[0].property_id]));
          }
        },
        error: (err: unknown) => {
          this.report.set(null);
          this.error.set(mapFinancialError(err, 'reports'));
        },
      });
  }
}
