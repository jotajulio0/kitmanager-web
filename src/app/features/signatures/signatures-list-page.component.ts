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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Subscription, finalize } from 'rxjs';
import { SignatureApiService } from '../../core/signatures/signature-api.service';
import {
  MappedSignatureError,
  mapSignatureError,
} from '../../core/signatures/signature-error.util';
import {
  EnvelopeResponse,
  ListEnvelopesFilters,
  SignatureDocumentType,
  SignatureEnvelopeStatus,
} from '../../core/signatures/signature.models';
import {
  signatureDocumentTypeLabel,
  signatureEnvelopeStatusBadge,
} from '../../core/signatures/signature.utils';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';
import { KmPaywallGateComponent } from '../../shared/components/paywall-gate/km-paywall-gate.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import { CreateEnvelopeModalComponent } from './create-envelope-modal.component';

interface FilterOption<T> {
  label: string;
  value: T;
}

@Component({
  selector: 'km-signatures-list-page',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    PaginatorModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    HasRoleDirective,
    KmPageHeaderComponent,
    KmPaywallGateComponent,
    KmEmptyStateComponent,
    KmStatusPillComponent,
    CreateEnvelopeModalComponent,
  ],
  templateUrl: './signatures-list-page.component.html',
  styleUrl: './signatures-list-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignaturesListPageComponent implements OnInit {
  private readonly signatureApi = inject(SignatureApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<MappedSignatureError | null>(null);
  protected readonly envelopes = signal<EnvelopeResponse[]>([]);
  protected readonly total = signal(0);
  protected readonly limit = signal(20);
  protected readonly offset = signal(0);

  protected readonly documentTypeFilter = signal<SignatureDocumentType | 'ALL'>('ALL');
  protected readonly statusFilter = signal<SignatureEnvelopeStatus | 'ALL'>('ALL');
  protected readonly leaseIdFilter = signal<string | null>(null);

  protected readonly createModalVisible = signal(false);

  protected readonly signatureDocumentTypeLabel = signatureDocumentTypeLabel;
  protected readonly signatureEnvelopeStatusBadge = signatureEnvelopeStatusBadge;

  protected readonly documentTypeOptions: FilterOption<SignatureDocumentType | 'ALL'>[] = [
    { label: 'Todos os documentos', value: 'ALL' },
    { label: 'Contrato de Locação', value: 'LEASE_CONTRACT' },
    { label: 'Termo Aditivo de Reajuste', value: 'READJUSTMENT_AMENDMENT' },
    { label: 'Laudo de Vistoria', value: 'INSPECTION_REPORT' },
  ];

  protected readonly statusOptions: FilterOption<SignatureEnvelopeStatus | 'ALL'>[] = [
    { label: 'Todos os status', value: 'ALL' },
    { label: 'Aguardando Assinaturas', value: 'PENDING' },
    { label: 'Selando PDF', value: 'SEALING' },
    { label: 'Concluído', value: 'COMPLETED' },
    { label: 'Cancelado', value: 'CANCELED' },
    { label: 'Expirado', value: 'EXPIRED' },
  ];

  protected readonly hasActiveFilters = computed(
    () =>
      this.documentTypeFilter() !== 'ALL' ||
      this.statusFilter() !== 'ALL' ||
      Boolean(this.leaseIdFilter()),
  );

  private listSub: Subscription | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.listSub?.unsubscribe();
    });
  }

  ngOnInit(): void {
    const queryLeaseId = this.route.snapshot.queryParamMap.get('lease_id');
    if (queryLeaseId?.trim()) {
      this.leaseIdFilter.set(queryLeaseId.trim());
    }
    this.loadEnvelopes();
  }

  protected loadEnvelopes(): void {
    this.loading.set(true);
    this.error.set(null);

    const filters: ListEnvelopesFilters = {
      limit: this.limit(),
      offset: this.offset(),
    };
    const docType = this.documentTypeFilter();
    if (docType !== 'ALL') {
      filters.document_type = docType;
    }
    const status = this.statusFilter();
    if (status !== 'ALL') {
      filters.status = status;
    }
    const leaseId = this.leaseIdFilter();
    if (leaseId) {
      filters.lease_id = leaseId;
    }

    this.listSub?.unsubscribe();
    this.listSub = this.signatureApi
      .listEnvelopes(filters)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => {
          this.envelopes.set(res.data ?? []);
          this.total.set(res.total ?? 0);
        },
        error: (err: unknown) => {
          this.error.set(mapSignatureError(err));
        },
      });
  }

  protected onFilterChange(): void {
    this.offset.set(0);
    this.loadEnvelopes();
  }

  protected clearLeaseFilter(): void {
    this.leaseIdFilter.set(null);
    this.offset.set(0);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { lease_id: null },
      queryParamsHandling: 'merge',
    });
    this.loadEnvelopes();
  }

  protected resetAllFilters(): void {
    this.documentTypeFilter.set('ALL');
    this.statusFilter.set('ALL');
    this.leaseIdFilter.set(null);
    this.offset.set(0);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { lease_id: null },
      queryParamsHandling: 'merge',
    });
    this.loadEnvelopes();
  }

  protected onPageChange(event: PaginatorState): void {
    const nextRows = event.rows ?? this.limit();
    const nextOffset = event.first ?? 0;
    this.limit.set(nextRows);
    this.offset.set(nextOffset);
    this.loadEnvelopes();
  }

  protected openCreateModal(): void {
    this.createModalVisible.set(true);
  }

  protected onEnvelopeCreated(): void {
    this.offset.set(0);
    this.loadEnvelopes();
  }

  protected formatSignerProgress(envelope: EnvelopeResponse): string {
    const signers = envelope.signers;
    if (!signers || signers.length === 0) {
      return '—';
    }
    const signedCount = signers.filter((s) => s.status === 'SIGNED').length;
    const word = signedCount === 1 ? 'assinado' : 'assinados';
    return `${signedCount}/${signers.length} ${word}`;
  }
}
