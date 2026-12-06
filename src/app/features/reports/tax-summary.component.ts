import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { TaxSummaryResponse } from '../../core/api/api-types';
import {
  MappedFinancialError,
  mapFinancialError,
  mapFinancialErrorAsync,
} from '../../core/api/financial-error.util';
import { triggerBlobDownload } from '../../core/utils/download.util';
import { formatCentsToBrl } from '../../core/utils/money.util';
import { formatMonthNamePtBr, formatYearMonthPtBr } from '../../core/utils/period.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmKpiCardComponent } from '../../shared/components/kpi-card/km-kpi-card.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { CpfCnpjPipe } from '../../shared/pipes/cpf-cnpj.pipe';
import { ReportsService, reportPaymentMethodLabel } from './reports.service';

interface YearOption {
  label: string;
  value: number;
}

function buildYearOptions(currentYear: number): YearOption[] {
  const maxYear = currentYear + 1;
  const options: YearOption[] = [];
  for (let year = maxYear; year >= 2000; year -= 1) {
    options.push({ label: String(year), value: year });
  }
  return options;
}

@Component({
  selector: 'km-tax-summary',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    CentsToBrlPipe,
    CpfCnpjPipe,
    KmEmptyStateComponent,
    KmKpiCardComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './tax-summary.component.html',
  styleUrl: './tax-summary.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaxSummaryComponent implements OnInit {
  private readonly reportsService = inject(ReportsService);
  private readonly messageService = inject(MessageService);

  private readonly currentYear = new Date().getFullYear();

  protected readonly yearOptions = buildYearOptions(this.currentYear);
  protected readonly selectedYear = signal<number>(this.currentYear);
  protected readonly loading = signal<boolean>(true);
  protected readonly exportingFormat = signal<'pdf' | 'csv' | null>(null);
  protected readonly report = signal<TaxSummaryResponse | null>(null);
  protected readonly error = signal<MappedFinancialError | null>(null);

  protected readonly formatMonthNamePtBr = formatMonthNamePtBr;
  protected readonly formatYearMonthPtBr = formatYearMonthPtBr;
  protected readonly reportPaymentMethodLabel = reportPaymentMethodLabel;

  protected readonly kpiReceiptsLabel = computed(() =>
    String(this.report()?.totals.receipt_count ?? 0),
  );
  protected readonly kpiGrossFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.gross_received_cents ?? 0),
  );
  protected readonly kpiFeesFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.gateway_fees_cents ?? 0),
  );
  protected readonly kpiNetFormatted = computed(() =>
    formatCentsToBrl(this.report()?.totals.net_received_cents ?? 0),
  );

  ngOnInit(): void {
    this.loadReport();
  }

  protected onYearChange(year: number): void {
    this.selectedYear.set(year);
    this.loadReport();
  }

  protected loadReport(): void {
    this.loading.set(true);
    this.error.set(null);

    this.reportsService
      .getTaxSummary(this.selectedYear())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.report.set(data),
        error: (err: unknown) => {
          this.report.set(null);
          this.error.set(mapFinancialError(err, 'reports'));
        },
      });
  }

  protected exportReport(format: 'pdf' | 'csv'): void {
    if (this.exportingFormat() !== null) {
      return;
    }

    const year = this.selectedYear();
    this.exportingFormat.set(format);

    this.reportsService
      .downloadTaxSummary(year, format)
      .pipe(finalize(() => this.exportingFormat.set(null)))
      .subscribe({
        next: (blob) => {
          triggerBlobDownload(blob, `irpf-carne-leao-${year}.${format}`);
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
}
