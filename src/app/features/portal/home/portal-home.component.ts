import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { PortalInvoiceResponse, PortalSummaryResponse } from '../../../core/api/api-types';
import { parseProblemDetail } from '../../../core/api/problem-detail.util';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { PortalSignatureApiService } from '../../../core/signatures/portal-signature-api.service';
import { sanitizeFilenameSegment, triggerBlobDownload } from '../../../core/utils/download.util';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../../shared/pipes/cents-to-brl.pipe';
import { PortalInvoiceDrawerComponent } from '../invoices/portal-invoice-drawer.component';
import { PortalService, formatPortalPropertyAddress } from '../portal.service';
import { PortalPreferencesCardComponent } from './portal-preferences-card.component';

@Component({
  selector: 'km-portal-home',
  imports: [
    DatePipe,
    RouterLink,
    ButtonModule,
    SkeletonModule,
    CentsToBrlPipe,
    KmStatusPillComponent,
    PortalInvoiceDrawerComponent,
    PortalPreferencesCardComponent,
  ],
  templateUrl: './portal-home.component.html',
  styleUrl: './portal-home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalHomeComponent implements OnInit {
  private readonly portalService = inject(PortalService);
  private readonly portalSignatureApi = inject(PortalSignatureApiService);
  protected readonly portalAuthStore = inject(PortalAuthStore);
  private readonly messageService = inject(MessageService);
  private readonly router = inject(Router);

  protected readonly loading = signal(true);
  protected readonly summary = signal<PortalSummaryResponse | null>(null);
  protected readonly paidInvoicesCount = signal(0);
  protected readonly pendingMySignaturesCount = signal(0);
  protected readonly downloadingContract = signal(false);

  // Payment Drawer opened directly from the Priority Payment Banner
  protected readonly drawerVisible = signal(false);
  protected readonly drawerInvoice = signal<PortalInvoiceResponse | null>(null);

  protected readonly firstName = computed(() => {
    const full = this.portalAuthStore.tenantProfile()?.fullName?.trim() ?? '';
    if (!full) {
      return 'Inquilino';
    }
    return full.split(/\s+/)[0];
  });

  protected readonly organizationName = computed(
    () => this.portalAuthStore.tenantProfile()?.organizationName ?? '',
  );

  protected readonly activeLease = computed(() => this.summary()?.active_lease ?? null);
  protected readonly nextInvoice = computed(() => this.summary()?.next_invoice ?? null);

  protected readonly propertyAddress = computed(() => {
    const lease = this.activeLease();
    return lease ? formatPortalPropertyAddress(lease) : '';
  });

  protected readonly heroMode = computed<'overdue' | 'pending' | 'clear'>(() => {
    const inv = this.nextInvoice();
    if (!inv) {
      return 'clear';
    }
    if (inv.status === 'OVERDUE') {
      return 'overdue';
    }
    if (inv.status === 'PENDING') {
      return 'pending';
    }
    return 'clear';
  });

  ngOnInit(): void {
    this.loadDashboard();
  }

  protected loadDashboard(): void {
    this.loading.set(true);
    forkJoin({
      summary: this.portalService.getSummary(),
      paid: this.portalService
        .listInvoices({ status: 'PAID', limit: 100, offset: 0 })
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      pendingSignatures: this.portalSignatureApi
        .listEnvelopes({ status: 'PENDING', limit: 20, offset: 0 })
        .pipe(catchError(() => of({ data: [], total: 0, limit: 20, offset: 0 }))),
      profile:
        this.portalAuthStore.tenantProfile()?.organizationName &&
        this.portalAuthStore.tenantProfile()?.whatsappNotificationsEnabled !== null
          ? of(null)
          : this.portalAuthStore.loadProfile(),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ summary, paid, pendingSignatures }) => {
          this.summary.set(summary);
          this.paidInvoicesCount.set(paid.data.length);
          const pendingForMe = (pendingSignatures.data ?? []).filter(
            (env) => env.status === 'PENDING' && env.my_status === 'PENDING',
          ).length;
          this.pendingMySignaturesCount.set(pendingForMe);
        },
        error: () => {
          this.summary.set(null);
          this.pendingMySignaturesCount.set(0);
        },
      });
  }

  protected openNextInvoicePayment(): void {
    const inv = this.nextInvoice();
    if (!inv) {
      return;
    }
    this.drawerInvoice.set(inv);
    this.drawerVisible.set(true);
  }

  protected onInvoiceUpdated(updated: PortalInvoiceResponse): void {
    this.drawerInvoice.set(updated);
    this.summary.update((curr) =>
      curr && curr.next_invoice?.id === updated.id ? { ...curr, next_invoice: updated } : curr,
    );
  }

  protected downloadActiveContract(): void {
    const lease = this.activeLease();
    if (!lease || this.downloadingContract()) {
      return;
    }

    this.downloadingContract.set(true);
    this.portalService
      .downloadContractPdf(lease.id)
      .pipe(finalize(() => this.downloadingContract.set(false)))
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

  protected openNewTicket(): void {
    void this.router.navigate(['/portal/maintenance'], { queryParams: { new: '1' } });
  }
}
