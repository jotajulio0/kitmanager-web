import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Subscription, catchError, finalize, of } from 'rxjs';
import {
  LeaseReadjustmentResponse,
  LeaseResponse,
  ReadjustLeaseRequest,
  ReadjustmentPreviewResponse,
} from '../../core/api/api-types';
import {
  MappedFinancialError,
  mapFinancialError,
  mapFinancialErrorAsync,
} from '../../core/api/financial-error.util';
import { AuthStore } from '../../core/auth/auth.store';
import { SignatureApiService } from '../../core/signatures/signature-api.service';
import { EnvelopeResponse } from '../../core/signatures/signature.models';
import { findBlockingEnvelope } from '../../core/signatures/signature.utils';
import { sanitizeFilenameSegment, triggerBlobDownload } from '../../core/utils/download.util';
import {
  estimateRentFromRateMicros,
  formatRateStringPtBr,
  formatYearMonth,
  formatYearMonthPtBr,
  normalizeCustomRatePercent,
} from '../../core/utils/period.util';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { CreateEnvelopeModalComponent } from '../signatures/create-envelope-modal.component';
import { LeasesService, readjustmentIndexLabel } from './leases.service';

@Component({
  selector: 'km-lease-readjustment-drawer',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    CheckboxModule,
    DrawerModule,
    InputTextModule,
    SkeletonModule,
    TableModule,
    TextareaModule,
    ToggleSwitchModule,
    HasRoleDirective,
    CentsToBrlPipe,
    KmStatusPillComponent,
    CreateEnvelopeModalComponent,
  ],
  templateUrl: './lease-readjustment-drawer.component.html',
  styleUrl: './lease-readjustment-drawer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaseReadjustmentDrawerComponent {
  private readonly leasesService = inject(LeasesService);
  private readonly signatureApi = inject(SignatureApiService);
  private readonly authStore = inject(AuthStore);
  private readonly messageService = inject(MessageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input.required<boolean>();
  readonly lease = input<LeaseResponse | null>(null);
  readonly unitLabel = input<string>('');
  readonly propertyName = input<string>('');
  readonly tenantName = input<string>('');

  readonly visibleChange = output<boolean>();
  readonly readjusted = output<LeaseReadjustmentResponse>();

  // State signals
  protected readonly loadingPreview = signal(false);
  protected readonly loadingHistory = signal(false);
  protected readonly submitting = signal(false);
  protected readonly downloadingId = signal<string | null>(null);

  protected readonly preview = signal<ReadjustmentPreviewResponse | null>(null);
  protected readonly history = signal<readonly LeaseReadjustmentResponse[]>([]);
  protected readonly previewError = signal<MappedFinancialError | null>(null);
  protected readonly submitError = signal<MappedFinancialError | null>(null);
  protected readonly historyError = signal<MappedFinancialError | null>(null);
  protected readonly lastCreatedReadjustment = signal<LeaseReadjustmentResponse | null>(null);
  protected readonly ratesExpanded = signal(false);
  protected readonly forceRequiredByServer = signal(false);
  protected readonly signAmendmentModalVisible = signal(false);
  protected readonly signingReadjustmentId = signal<string | null>(null);
  protected readonly amendmentEnvelopes = signal<readonly EnvelopeResponse[]>([]);

  // Form controls as signals
  protected readonly effectiveMonth = signal<string>(formatYearMonth(new Date()));
  protected readonly allowNegative = signal<boolean>(false);
  protected readonly useManualRate = signal<boolean>(false);
  protected readonly customRateInput = signal<string>('');
  protected readonly forceOverride = signal<boolean>(false);
  protected readonly notifyTenant = signal<boolean>(true);
  protected readonly notes = signal<string>('');

  // Helpers exposed to template
  protected readonly readjustmentIndexLabel = readjustmentIndexLabel;
  protected readonly formatYearMonthPtBr = formatYearMonthPtBr;
  protected readonly formatRateStringPtBr = formatRateStringPtBr;

  protected readonly isActiveLease = computed(() => this.lease()?.status === 'ACTIVE');
  protected readonly isFixedIndex = computed(() => {
    const idx = this.preview()?.index_code ?? this.lease()?.readjustment_index;
    return idx === 'FIXED';
  });
  protected readonly canApply = computed(
    () => this.isActiveLease() && this.authStore.hasRole(['ADMIN', 'MANAGER']),
  );
  protected readonly isAdmin = computed(() => this.authStore.hasRole('ADMIN'));
  protected readonly isViewer = computed(() => this.authStore.hasRole('VIEWER'));

  protected readonly effectiveManualMode = computed(
    () => this.isFixedIndex() || this.useManualRate(),
  );

  protected readonly parsedCustomRate = computed(() =>
    normalizeCustomRatePercent(this.customRateInput()),
  );

  protected readonly negativeCustomRateBlocked = computed(() => {
    if (!this.effectiveManualMode()) {
      return false;
    }
    const parsed = this.parsedCustomRate();
    return parsed.valid && parsed.isNegative && !this.allowNegative();
  });

  protected readonly requiresForceConfirmation = computed(
    () => Boolean(this.preview()?.already_readjusted_recently) || this.forceRequiredByServer(),
  );

  protected readonly displayedCurrentRentCents = computed(
    () => this.preview()?.current_rent_cents ?? this.lease()?.rent_amount_cents ?? 0,
  );

  protected readonly displayedNewRentCents = computed(() => {
    const current = this.displayedCurrentRentCents();
    if (this.effectiveManualMode()) {
      const parsed = this.parsedCustomRate();
      if (parsed.valid && parsed.scaledMicros !== null) {
        return estimateRentFromRateMicros(current, parsed.scaledMicros);
      }
      return current;
    }
    return this.preview()?.suggested_new_rent_cents ?? current;
  });

  protected readonly displayedDeltaCents = computed(
    () => this.displayedNewRentCents() - this.displayedCurrentRentCents(),
  );

  protected readonly validationIssue = computed<string | null>(() => {
    if (!this.effectiveMonth()) {
      return 'Selecione a competência de vigência.';
    }

    if (this.effectiveManualMode()) {
      const parsed = this.parsedCustomRate();
      if (!parsed.valid) {
        return this.isFixedIndex()
          ? 'Contratos com índice Fixo exigem informar manualmente o percentual de reajuste.'
          : (parsed.error ?? 'Informe um percentual de reajuste válido.');
      }
      if (parsed.isNegative && !this.allowNegative()) {
        return 'Para aplicar redução (taxa negativa), marque explicitamente a opção "Permitir redução do valor (taxa negativa)".';
      }
    } else if (this.preview()?.missing_index_data) {
      return 'Ainda não há 12 meses completos do índice oficial sincronizados. Sincronize os índices do BCB ou informe uma taxa manual.';
    }

    if (this.requiresForceConfirmation() && !this.forceOverride()) {
      return 'Marque a confirmação de reajuste extraordinário para prosseguir.';
    }

    if (this.notes().length > 1000) {
      return 'As observações devem ter no máximo 1000 caracteres.';
    }

    return null;
  });

  protected readonly canSubmit = computed(
    () =>
      this.canApply() &&
      !this.submitting() &&
      !this.loadingPreview() &&
      this.validationIssue() === null,
  );

  private readonly openLeaseKey = computed(() => {
    if (!this.visible()) {
      return null;
    }
    const currentLease = this.lease();
    if (!currentLease) {
      return null;
    }
    return `${currentLease.id}:${currentLease.rent_amount_cents}:${currentLease.status}`;
  });

  private previewSub: Subscription | null = null;
  private historySub: Subscription | null = null;
  private amendmentEnvelopesSub: Subscription | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelInFlightLoads();
    });

    effect((onCleanup) => {
      const leaseKey = this.openLeaseKey();

      untracked(() => {
        if (!leaseKey) {
          this.cancelInFlightLoads();
          return;
        }

        const currentLease = this.lease();
        if (!currentLease) {
          return;
        }

        this.resetFormForLease(currentLease);
        this.loadHistory(currentLease.id);
        if (currentLease.status === 'ACTIVE') {
          this.loadPreview(currentLease.id);
        }
      });

      onCleanup(() => {
        this.cancelInFlightLoads();
      });
    });
  }

  protected onVisibleChange(next: boolean): void {
    this.visibleChange.emit(next);
  }

  protected onEffectiveMonthChange(month: string): void {
    this.effectiveMonth.set(month);
    this.submitError.set(null);
    this.forceRequiredByServer.set(false);
    const currentLease = this.lease();
    if (currentLease && currentLease.status === 'ACTIVE' && month) {
      this.loadPreview(currentLease.id);
    }
  }

  protected onAllowNegativeChange(allowed: boolean): void {
    this.allowNegative.set(allowed);
    this.submitError.set(null);
    const currentLease = this.lease();
    if (currentLease && currentLease.status === 'ACTIVE') {
      this.loadPreview(currentLease.id);
    }
  }

  protected onUseManualRateChange(enabled: boolean): void {
    if (this.isFixedIndex()) {
      this.useManualRate.set(true);
      return;
    }
    this.useManualRate.set(enabled);
    this.submitError.set(null);
    if (!enabled) {
      this.customRateInput.set('');
    }
  }

  protected enableManualFallback(): void {
    this.useManualRate.set(true);
    this.submitError.set(null);
  }

  protected toggleRatesBreakdown(): void {
    this.ratesExpanded.update((open) => !open);
  }

  protected goToEconomicIndices(): void {
    this.visibleChange.emit(false);
    void this.router.navigate(['/reports/economic-indices']);
  }

  protected applyReadjustment(): void {
    const currentLease = this.lease();
    if (!currentLease || !this.canSubmit()) {
      return;
    }

    const payload: ReadjustLeaseRequest = {
      effective_month: this.effectiveMonth(),
      allow_negative: this.allowNegative(),
      force: this.forceOverride(),
      notify_tenant: this.notifyTenant(),
      notes: this.notes().trim() || null,
    };

    if (this.effectiveManualMode()) {
      const parsed = this.parsedCustomRate();
      if (!parsed.valid || !parsed.normalized) {
        return;
      }
      payload.custom_rate_percent = parsed.normalized;
    } else {
      payload.custom_rate_percent = null;
    }

    this.submitting.set(true);
    this.submitError.set(null);

    this.leasesService
      .applyReadjustment(currentLease.id, payload)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (created) => {
          this.lastCreatedReadjustment.set(created);
          this.forceRequiredByServer.set(false);
          this.forceOverride.set(false);
          this.notes.set('');
          this.messageService.add({
            severity: 'success',
            summary: 'Reajuste aplicado',
            detail: `Novo valor de aluguel registrado com vigência em ${formatYearMonthPtBr(created.effective_month)}.`,
            life: 5000,
          });
          this.history.update((items) => [created, ...items.filter((i) => i.id !== created.id)]);
          this.readjusted.emit(created);
          this.loadPreview(currentLease.id);
        },
        error: (err: unknown) => {
          const mapped = mapFinancialError(err, 'readjustment');
          this.submitError.set(mapped);
          if (mapped.kind === 'recent_readjustment') {
            this.forceRequiredByServer.set(true);
          }
        },
      });
  }

  protected downloadAmendment(item: LeaseReadjustmentResponse): void {
    const currentLease = this.lease();
    if (!currentLease || this.downloadingId() === item.id) {
      return;
    }

    this.downloadingId.set(item.id);
    this.leasesService
      .downloadAmendmentPdf(currentLease.id, item.id)
      .pipe(finalize(() => this.downloadingId.set(null)))
      .subscribe({
        next: (blob) => {
          const unitSlug = sanitizeFilenameSegment(this.unitLabel()) || currentLease.id.slice(0, 8);
          const monthSlug = sanitizeFilenameSegment(item.effective_month.slice(0, 7)) || 'reajuste';
          triggerBlobDownload(blob, `termo-aditivo-${unitSlug}-${monthSlug}.pdf`);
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

  private cancelInFlightLoads(): void {
    this.previewSub?.unsubscribe();
    this.previewSub = null;
    this.historySub?.unsubscribe();
    this.historySub = null;
    this.amendmentEnvelopesSub?.unsubscribe();
    this.amendmentEnvelopesSub = null;
  }

  protected loadPreview(leaseId: string): void {
    this.previewSub?.unsubscribe();
    this.loadingPreview.set(true);
    this.previewError.set(null);

    this.previewSub = this.leasesService
      .previewReadjustment(leaseId, {
        effectiveMonth: this.effectiveMonth(),
        allowNegative: this.allowNegative(),
      })
      .pipe(finalize(() => this.loadingPreview.set(false)))
      .subscribe({
        next: (data) => {
          this.preview.set(data);
          if (data.index_code === 'FIXED') {
            this.useManualRate.set(true);
          }
        },
        error: (err: unknown) => {
          this.preview.set(null);
          this.previewError.set(mapFinancialError(err, 'readjustment'));
        },
      });
  }

  protected openSignAmendmentModal(item: LeaseReadjustmentResponse): void {
    this.signingReadjustmentId.set(item.id);
    this.signAmendmentModalVisible.set(true);
  }

  protected getAmendmentBlockingEnvelope(readjustmentId: string): EnvelopeResponse | null {
    return findBlockingEnvelope(
      this.amendmentEnvelopes(),
      (env) =>
        env.document_type === 'READJUSTMENT_AMENDMENT' && env.readjustment_id === readjustmentId,
    );
  }

  protected openEnvelopeDetail(envelopeId: string): void {
    this.visibleChange.emit(false);
    void this.router.navigate(['/signatures', envelopeId]);
  }

  protected onAmendmentEnvelopeCreated(created: EnvelopeResponse): void {
    this.amendmentEnvelopes.update((list) => [created, ...list.filter((e) => e.id !== created.id)]);
  }

  private loadHistory(leaseId: string): void {
    this.historySub?.unsubscribe();
    this.amendmentEnvelopesSub?.unsubscribe();
    this.loadingHistory.set(true);
    this.historyError.set(null);

    this.historySub = this.leasesService
      .listReadjustments(leaseId)
      .pipe(finalize(() => this.loadingHistory.set(false)))
      .subscribe({
        next: (res) => {
          const items = res.data ?? [];
          this.history.set(items);
          if (items.length > 0) {
            this.loadAmendmentEnvelopes(leaseId);
          } else {
            this.amendmentEnvelopes.set([]);
          }
        },
        error: (err: unknown) => {
          this.history.set([]);
          this.amendmentEnvelopes.set([]);
          this.historyError.set(mapFinancialError(err, 'readjustment'));
        },
      });
  }

  private loadAmendmentEnvelopes(leaseId: string): void {
    this.amendmentEnvelopesSub?.unsubscribe();
    this.amendmentEnvelopesSub = this.signatureApi
      .listEnvelopes({ lease_id: leaseId, document_type: 'READJUSTMENT_AMENDMENT', limit: 100, offset: 0 })
      .pipe(catchError(() => of({ data: [], total: 0, limit: 100, offset: 0 })))
      .subscribe({
        next: (res) => this.amendmentEnvelopes.set(res.data ?? []),
      });
  }

  private resetFormForLease(currentLease: LeaseResponse): void {
    this.effectiveMonth.set(formatYearMonth(new Date()));
    this.allowNegative.set(false);
    this.useManualRate.set(currentLease.readjustment_index === 'FIXED');
    this.customRateInput.set('');
    this.forceOverride.set(false);
    this.forceRequiredByServer.set(false);
    this.notifyTenant.set(true);
    this.notes.set('');
    this.preview.set(null);
    this.previewError.set(null);
    this.submitError.set(null);
    this.historyError.set(null);
    this.lastCreatedReadjustment.set(null);
    this.ratesExpanded.set(false);
  }
}
