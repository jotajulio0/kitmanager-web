import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Subscription, finalize } from 'rxjs';
import { PortalSignatureApiService } from '../../../core/signatures/portal-signature-api.service';
import {
  MappedSignatureError,
  mapSignatureError,
  mapSignatureErrorAsync,
} from '../../../core/signatures/signature-error.util';
import {
  ListPortalEnvelopesFilters,
  PortalEnvelopeResponse,
} from '../../../core/signatures/signature.models';
import {
  downloadSignaturePdfBlob,
  signatureDocumentTypeLabel,
} from '../../../core/signatures/signature.utils';
import { sanitizeFilenameSegment } from '../../../core/utils/download.util';
import { KmEmptyStateComponent } from '../../../shared/components/empty-state/km-empty-state.component';
import {
  KmPillTone,
  KmStatusPillComponent,
} from '../../../shared/components/status-pill/km-status-pill.component';

type PortalSignatureFilter = 'ALL' | 'PENDING' | 'COMPLETED' | 'CLOSED';

interface FilterOption {
  label: string;
  value: PortalSignatureFilter;
}

interface ActionBadge {
  label: string;
  tone: KmPillTone;
  icon: string | null;
}

@Component({
  selector: 'km-portal-signatures-list',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    PaginatorModule,
    SelectButtonModule,
    SkeletonModule,
    TableModule,
    KmEmptyStateComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './portal-signatures-list.component.html',
  styleUrl: './portal-signatures-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalSignaturesListComponent implements OnInit {
  private readonly portalSignatureApi = inject(PortalSignatureApiService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<MappedSignatureError | null>(null);
  protected readonly rawEnvelopes = signal<PortalEnvelopeResponse[]>([]);
  protected readonly total = signal(0);
  protected readonly limit = signal(20);
  protected readonly offset = signal(0);
  protected readonly statusFilter = signal<PortalSignatureFilter>('ALL');
  protected readonly downloadingId = signal<string | null>(null);

  protected readonly signatureDocumentTypeLabel = signatureDocumentTypeLabel;

  protected readonly filterOptions: FilterOption[] = [
    { label: 'Todos', value: 'ALL' },
    { label: 'Pendentes', value: 'PENDING' },
    { label: 'Concluídos', value: 'COMPLETED' },
    { label: 'Cancelados/Expirados', value: 'CLOSED' },
  ];

  protected readonly visibleEnvelopes = computed<PortalEnvelopeResponse[]>(() => {
    const items = this.rawEnvelopes();
    if (this.statusFilter() === 'CLOSED') {
      return items.filter((env) => env.status === 'CANCELED' || env.status === 'EXPIRED');
    }
    return items;
  });

  protected readonly effectiveTotal = computed<number>(() =>
    this.statusFilter() === 'CLOSED' ? this.visibleEnvelopes().length : this.total(),
  );

  private listSub: Subscription | null = null;
  private downloadSub: Subscription | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.listSub?.unsubscribe();
      this.downloadSub?.unsubscribe();
    });
  }

  ngOnInit(): void {
    this.loadEnvelopes();
  }

  protected loadEnvelopes(): void {
    this.loading.set(true);
    this.error.set(null);

    const filterValue = this.statusFilter();
    const filters: ListPortalEnvelopesFilters = {
      limit: filterValue === 'CLOSED' ? 50 : this.limit(),
      offset: filterValue === 'CLOSED' ? 0 : this.offset(),
    };
    if (filterValue === 'PENDING' || filterValue === 'COMPLETED') {
      filters.status = filterValue;
    }

    this.listSub?.unsubscribe();
    this.listSub = this.portalSignatureApi
      .listEnvelopes(filters)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => {
          this.rawEnvelopes.set(res.data ?? []);
          this.total.set(res.total ?? 0);
        },
        error: (err: unknown) => {
          this.error.set(mapSignatureError(err));
        },
      });
  }

  protected onFilterChange(nextFilter: PortalSignatureFilter): void {
    if (!nextFilter || nextFilter === this.statusFilter()) {
      return;
    }
    this.statusFilter.set(nextFilter);
    this.offset.set(0);
    this.loadEnvelopes();
  }

  protected onPageChange(event: PaginatorState): void {
    this.limit.set(event.rows ?? this.limit());
    this.offset.set(event.first ?? 0);
    this.loadEnvelopes();
  }

  protected resolveActionBadge(env: PortalEnvelopeResponse): ActionBadge {
    if (env.status === 'PENDING' && env.my_status === 'PENDING') {
      return { label: 'Sua assinatura pendente', tone: 'warning', icon: 'pi pi-pencil' };
    }
    if (env.my_status === 'SIGNED' && env.status === 'PENDING') {
      return { label: 'Aguardando outras partes', tone: 'info', icon: 'pi pi-clock' };
    }
    if (env.status === 'SEALING') {
      return { label: 'Selando documento', tone: 'info', icon: 'pi pi-sync' };
    }
    if (env.status === 'COMPLETED') {
      return { label: 'Concluído e Selado', tone: 'success', icon: 'pi pi-verified' };
    }
    if (env.status === 'CANCELED') {
      return { label: 'Cancelado', tone: 'neutral', icon: null };
    }
    return { label: 'Expirado', tone: 'danger', icon: null };
  }

  protected downloadSignedPdf(env: PortalEnvelopeResponse): void {
    if (!env.signed_pdf_ready || this.downloadingId()) {
      return;
    }
    this.downloadingId.set(env.id);
    this.downloadSub?.unsubscribe();
    this.downloadSub = this.portalSignatureApi
      .downloadDocument(env.id, 'signed')
      .pipe(finalize(() => this.downloadingId.set(null)))
      .subscribe({
        next: (blob) => {
          const slug = sanitizeFilenameSegment(env.title) || env.id.slice(0, 8);
          downloadSignaturePdfBlob(blob, `${slug}-assinado.pdf`);
        },
        error: async (err: unknown) => {
          const mapped = await mapSignatureErrorAsync(err);
          this.messageService.add({
            severity: mapped.kind === 'rate_limited' ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }
}
