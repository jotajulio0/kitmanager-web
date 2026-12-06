import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import {
  DelinquencyAgingBucket,
  DelinquencyBucket,
  DelinquencyReportResponse,
} from '../../core/api/api-types';
import { MappedFinancialError, mapFinancialError } from '../../core/api/financial-error.util';
import { formatYearMonthPtBr } from '../../core/utils/period.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import {
  KmPillTone,
  KmStatusPillComponent,
} from '../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { ReportsFilterStore } from './reports-filter.store';
import { ReportsService } from './reports.service';

interface AgingTierCard {
  key: DelinquencyAgingBucket;
  label: string;
  tone: KmPillTone;
  bucket: DelinquencyBucket;
}

const BUCKET_META: Readonly<Record<DelinquencyAgingBucket, { label: string; tone: KmPillTone }>> = {
  days_1_15: { label: '1 a 15 dias', tone: 'info' },
  days_16_30: { label: '16 a 30 dias', tone: 'warning' },
  days_31_60: { label: '31 a 60 dias', tone: 'warning' },
  days_61_plus: { label: 'Mais de 60 dias', tone: 'danger' },
};

@Component({
  selector: 'km-delinquency-report',
  imports: [
    DatePipe,
    ButtonModule,
    SkeletonModule,
    TableModule,
    CentsToBrlPipe,
    KmEmptyStateComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './delinquency-report.component.html',
  styleUrl: './delinquency-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DelinquencyReportComponent {
  private readonly reportsService = inject(ReportsService);
  private readonly filterStore = inject(ReportsFilterStore);
  private readonly router = inject(Router);

  protected readonly loading = signal<boolean>(true);
  protected readonly report = signal<DelinquencyReportResponse | null>(null);
  protected readonly error = signal<MappedFinancialError | null>(null);

  protected readonly formatYearMonthPtBr = formatYearMonthPtBr;

  protected readonly tierCards = computed<AgingTierCard[]>(() => {
    const buckets = this.report()?.buckets;
    if (!buckets) {
      return [];
    }
    const order: DelinquencyAgingBucket[] = [
      'days_1_15',
      'days_16_30',
      'days_31_60',
      'days_61_plus',
    ];
    return order.map((key) => ({
      key,
      label: BUCKET_META[key].label,
      tone: BUCKET_META[key].tone,
      bucket: buckets[key],
    }));
  });

  constructor() {
    effect(() => {
      const propertyId = this.filterStore.selectedPropertyId();
      this.fetchReport(propertyId);
    });
  }

  protected reload(): void {
    this.fetchReport(this.filterStore.selectedPropertyId());
  }

  protected bucketMeta(bucket: DelinquencyAgingBucket): { label: string; tone: KmPillTone } {
    return BUCKET_META[bucket] ?? { label: bucket, tone: 'neutral' };
  }

  protected openInvoice(invoiceId: string): void {
    void this.router.navigate(['/billing/invoices'], {
      queryParams: { invoiceId },
    });
  }

  private fetchReport(propertyId: string | null): void {
    this.loading.set(true);
    this.error.set(null);

    this.reportsService
      .getDelinquency(propertyId)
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
