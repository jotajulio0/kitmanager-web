import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { finalize } from 'rxjs';
import { PortalLeaseResponse } from '../../../core/api/api-types';
import { parseProblemDetail } from '../../../core/api/problem-detail.util';
import { sanitizeFilenameSegment, triggerBlobDownload } from '../../../core/utils/download.util';
import { KmEmptyStateComponent } from '../../../shared/components/empty-state/km-empty-state.component';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../../shared/pipes/cents-to-brl.pipe';
import {
  PortalService,
  formatPortalPropertyAddress,
  portalGuaranteeTypeLabel,
  portalReadjustmentIndexLabel,
} from '../portal.service';

@Component({
  selector: 'km-portal-leases',
  imports: [
    DatePipe,
    ButtonModule,
    SkeletonModule,
    CentsToBrlPipe,
    KmEmptyStateComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './portal-leases.component.html',
  styleUrl: './portal-leases.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalLeasesComponent implements OnInit {
  private readonly portalService = inject(PortalService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly leases = signal<readonly PortalLeaseResponse[]>([]);
  protected readonly downloadingLeaseId = signal<string | null>(null);

  protected readonly formatAddress = formatPortalPropertyAddress;
  protected readonly guaranteeLabel = portalGuaranteeTypeLabel;
  protected readonly indexLabel = portalReadjustmentIndexLabel;

  protected readonly activeLeases = computed(() =>
    this.leases().filter((lease) => lease.status === 'ACTIVE')
  );

  protected readonly pastLeases = computed(() =>
    this.leases().filter((lease) => lease.status !== 'ACTIVE')
  );

  ngOnInit(): void {
    this.loadLeases();
  }

  protected loadLeases(): void {
    this.loading.set(true);
    this.portalService
      .listLeases()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => {
          this.leases.set(res.data);
        },
        error: () => {
          this.leases.set([]);
        },
      });
  }

  protected downloadContract(lease: PortalLeaseResponse): void {
    if (this.downloadingLeaseId() === lease.id) {
      return;
    }

    this.downloadingLeaseId.set(lease.id);
    this.portalService
      .downloadContractPdf(lease.id)
      .pipe(finalize(() => this.downloadingLeaseId.set(null)))
      .subscribe({
        next: (blob) => {
          const unitSeg = sanitizeFilenameSegment(lease.unit_identifier) || 'unidade';
          triggerBlobDownload(blob, `contrato-${unitSeg}.pdf`);
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          this.messageService.add({
            severity: 'error',
            summary: problem.title,
            detail: problem.detail,
          });
        },
      });
  }
}
