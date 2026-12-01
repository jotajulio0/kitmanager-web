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
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { InvoiceStatus, PortalInvoiceResponse } from '../../../core/api/api-types';
import { parseProblemDetail } from '../../../core/api/problem-detail.util';
import { sanitizeFilenameSegment, triggerBlobDownload } from '../../../core/utils/download.util';
import { KmEmptyStateComponent } from '../../../shared/components/empty-state/km-empty-state.component';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../../shared/pipes/cents-to-brl.pipe';
import { PortalService } from '../portal.service';
import { PortalInvoiceDrawerComponent } from './portal-invoice-drawer.component';

type PortalInvoiceFilter = 'ALL' | InvoiceStatus;

interface FilterOption {
  label: string;
  value: PortalInvoiceFilter;
}

@Component({
  selector: 'km-portal-invoices',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    SelectButtonModule,
    SkeletonModule,
    TableModule,
    CentsToBrlPipe,
    KmEmptyStateComponent,
    KmStatusPillComponent,
    PortalInvoiceDrawerComponent,
  ],
  templateUrl: './portal-invoices.component.html',
  styleUrl: './portal-invoices.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalInvoicesComponent implements OnInit {
  private readonly portalService = inject(PortalService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly invoices = signal<PortalInvoiceResponse[]>([]);
  protected readonly statusFilter = signal<PortalInvoiceFilter>('ALL');
  protected readonly downloadingReceiptId = signal<string | null>(null);

  // Payment / 2ª Via Drawer
  protected readonly drawerVisible = signal(false);
  protected readonly selectedInvoice = signal<PortalInvoiceResponse | null>(null);

  protected readonly filterOptions: FilterOption[] = [
    { label: 'Todas', value: 'ALL' },
    { label: 'Pendentes', value: 'PENDING' },
    { label: 'Em atraso', value: 'OVERDUE' },
    { label: 'Pagas', value: 'PAID' },
  ];

  protected readonly filteredInvoices = computed(() => {
    const filter = this.statusFilter();
    const list = this.invoices();
    if (filter === 'ALL') {
      return list;
    }
    return list.filter((inv) => inv.status === filter);
  });

  ngOnInit(): void {
    this.loadInvoices();
  }

  protected loadInvoices(): void {
    this.loading.set(true);
    this.portalService
      .listInvoices({ limit: 100, offset: 0 })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => {
          this.invoices.set(res.data);
        },
        error: () => {
          this.invoices.set([]);
        },
      });
  }

  protected openInvoiceDrawer(invoice: PortalInvoiceResponse): void {
    this.selectedInvoice.set(invoice);
    this.drawerVisible.set(true);
  }

  protected onInvoiceUpdated(updated: PortalInvoiceResponse): void {
    this.selectedInvoice.set(updated);
    this.invoices.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
  }

  protected downloadReceipt(invoice: PortalInvoiceResponse): void {
    if (invoice.status !== 'PAID' || this.downloadingReceiptId() === invoice.id) {
      return;
    }

    this.downloadingReceiptId.set(invoice.id);
    this.portalService
      .downloadReceiptPdf(invoice.id)
      .pipe(finalize(() => this.downloadingReceiptId.set(null)))
      .subscribe({
        next: (blob) => {
          const unitSeg = sanitizeFilenameSegment(invoice.unit_identifier) || 'unidade';
          const refSeg = invoice.reference_month.slice(0, 7);
          triggerBlobDownload(blob, `recibo-${unitSeg}-${refSeg}.pdf`);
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
