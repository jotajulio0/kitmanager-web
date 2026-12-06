import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { FinancialStatementResponse } from '../../core/api/api-types';
import {
  MappedFinancialError,
  mapFinancialError,
  mapFinancialErrorAsync,
} from '../../core/api/financial-error.util';
import { sanitizeFilenameSegment, triggerBlobDownload } from '../../core/utils/download.util';
import { formatCentsToBrl } from '../../core/utils/money.util';
import {
  formatYearMonthPtBr,
  getCurrentYearRange,
  getTrailingMonthRange,
  validateReportMonthRange,
} from '../../core/utils/period.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmKpiCardComponent } from '../../shared/components/kpi-card/km-kpi-card.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { CpfCnpjPipe } from '../../shared/pipes/cpf-cnpj.pipe';
import { ReportsFilterStore } from './reports-filter.store';
import { ReportsService, reportCategoryLabel } from './reports.service';

@Component({
  selector: 'km-financial-statement',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SkeletonModule,
    TableModule,
    CentsToBrlPipe,
    CpfCnpjPipe,
    KmEmptyStateComponent,
    KmKpiCardComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './financial-statement.component.html',
  styleUrl: './financial-statement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinancialStatementComponent {
  private readonly reportsService = inject(ReportsService);
  private readonly filterStore = inject(ReportsFilterStore);
  private readonly messageService = inject(MessageService);

  private readonly defaultRange = getTrailingMonthRange(6);

  protected readonly fromMonth = signal<string>(this.defaultRange.from);
  protected readonly toMonth = signal<string>(this.defaultRange.to);
  protected readonly loading = signal<boolean>(true);
  protected readonly exportingFormat = signal<'pdf' | 'csv' | null>(null);
  protected readonly report = signal<FinancialStatementResponse | null>(null);
  protected readonly error = signal<MappedFinancialError | null>(null);

  protected readonly formatYearMonthPtBr = formatYearMonthPtBr;
  protected readonly reportCategoryLabel = reportCategoryLabel;

  protected readonly rangeValidationError = computed(() =>
    validateReportMonthRange(this.fromMonth(), this.toMonth(), 24),
  );

  protected readonly kpiInflowsFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.total_inflows_cents ?? 0),
  );
  protected readonly kpiFeesFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.total_gateway_fees_cents ?? 0),
  );
  protected readonly kpiOutflowsFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.total_outflows_cents ?? 0),
  );
  protected readonly kpiNetResultCents = computed(
    () => this.report()?.totals.net_result_cents ?? 0,
  );
  protected readonly kpiNetResultFormatted = computed(() =>
    formatCentsToBrl(this.kpiNetResultCents()),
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

  protected reload(): void {
    if (this.rangeValidationError()) {
      return;
    }
    this.fetchReport(this.fromMonth(), this.toMonth(), this.filterStore.selectedPropertyId());
  }

  protected exportReport(format: 'pdf' | 'csv'): void {
    if (this.rangeValidationError() || this.exportingFormat() !== null) {
      return;
    }

    const from = this.fromMonth();
    const to = this.toMonth();
    const propertyId = this.filterStore.selectedPropertyId();

    this.exportingFormat.set(format);
    this.reportsService
      .downloadFinancialStatement(from, to, format, propertyId)
      .pipe(finalize(() => this.exportingFormat.set(null)))
      .subscribe({
        next: (blob) => {
          const fromSlug = sanitizeFilenameSegment(from) || 'inicio';
          const toSlug = sanitizeFilenameSegment(to) || 'fim';
          triggerBlobDownload(blob, `demonstrativo-financeiro-${fromSlug}-a-${toSlug}.${format}`);
        },
        error: (err: unknown) => {
          void mapFinancialErrorAsync(err, 'export').then((mapped) => {
            this.messageService.add({
              severity: 'error',
              summary: mapped.title,
              detail: mapped.detail,
              life: 5500,
            });
          });
        },
      });
  }

  private fetchReport(from: string, to: string, propertyId: string | null): void {
    this.loading.set(true);
    this.error.set(null);

    this.reportsService
      .getFinancialStatement(from, to, propertyId)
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
