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
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { Subscription, catchError, finalize, forkJoin, of } from 'rxjs';
import {
  AttachmentResponse,
  LeaseReadjustmentResponse,
  LeaseResponse,
  TenantResponse,
  UnitResponse,
} from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { SignatureApiService } from '../../core/signatures/signature-api.service';
import {
  MappedSignatureError,
  mapSignatureError,
} from '../../core/signatures/signature-error.util';
import {
  AdditionalSignerInput,
  CreateEnvelopeRequest,
  EnvelopeResponse,
  SignatureDocumentType,
  SignerResponse,
} from '../../core/signatures/signature.models';
import {
  findBlockingEnvelope,
  formatSignatureCpf,
  formatSignaturePhoneBr,
  isValidSignatureCpf,
  signatureDocumentTypeLabel,
  signatureSignerRoleLabel,
  stripNonAsciiDigits,
} from '../../core/signatures/signature.utils';
import { brazilianPhoneValidator } from '../../core/utils/document.util';
import { formatRateStringPtBr, formatYearMonthPtBr } from '../../core/utils/period.util';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { LeasesService } from '../leases/leases.service';
import { PropertiesService } from '../properties/properties.service';
import { TenantsService } from '../tenants/tenants.service';

export const MAX_ADDITIONAL_SIGNERS = 3;

interface SelectOption<T> {
  label: string;
  value: T;
  disabled?: boolean;
}

const strictCpfValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const raw = typeof control.value === 'string' ? control.value : '';
  if (!stripNonAsciiDigits(raw)) {
    return null;
  }
  return isValidSignatureCpf(raw) ? null : { invalidCpf: true };
};

const optionalTrimmedEmailValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const raw = typeof control.value === 'string' ? control.value.trim() : '';
  if (!raw) {
    return null;
  }
  return Validators.email({ value: raw } as AbstractControl);
};

@Component({
  selector: 'km-create-envelope-modal',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    SkeletonModule,
    KmStatusPillComponent,
  ],
  templateUrl: './create-envelope-modal.component.html',
  styleUrl: './create-envelope-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateEnvelopeModalComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authStore = inject(AuthStore);
  private readonly signatureApi = inject(SignatureApiService);
  private readonly leasesService = inject(LeasesService);
  private readonly propertiesService = inject(PropertiesService);
  private readonly tenantsService = inject(TenantsService);
  private readonly messageService = inject(MessageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input.required<boolean>();
  readonly initialDocumentType = input<SignatureDocumentType | null | undefined>(null);
  readonly initialLeaseId = input<string | null | undefined>(null);
  readonly initialReadjustmentId = input<string | null | undefined>(null);
  readonly initialAttachmentId = input<string | null | undefined>(null);
  readonly initialUnitId = input<string | null | undefined>(null);

  readonly visibleChange = output<boolean>();
  readonly created = output<EnvelopeResponse>();

  protected readonly maxAdditionalSigners = MAX_ADDITIONAL_SIGNERS;
  protected readonly signatureSignerRoleLabel = signatureSignerRoleLabel;
  protected readonly signatureDocumentTypeLabel = signatureDocumentTypeLabel;

  protected readonly documentTypeOptions: SelectOption<SignatureDocumentType>[] = [
    { label: 'Contrato de Locação', value: 'LEASE_CONTRACT' },
    { label: 'Termo Aditivo de Reajuste', value: 'READJUSTMENT_AMENDMENT' },
    { label: 'Laudo de Vistoria', value: 'INSPECTION_REPORT' },
  ];

  protected readonly additionalRoleOptions: SelectOption<'GUARANTOR' | 'WITNESS'>[] = [
    { label: 'Fiador', value: 'GUARANTOR' },
    { label: 'Testemunha', value: 'WITNESS' },
  ];

  protected readonly loadingCatalog = signal(false);
  protected readonly loadingDependencies = signal(false);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<MappedSignatureError | null>(null);
  protected readonly createdEnvelope = signal<EnvelopeResponse | null>(null);
  protected readonly copiedSignerId = signal<string | null>(null);

  protected readonly leases = signal<readonly LeaseResponse[]>([]);
  protected readonly units = signal<readonly UnitResponse[]>([]);
  protected readonly tenants = signal<readonly TenantResponse[]>([]);
  protected readonly existingEnvelopes = signal<readonly EnvelopeResponse[]>([]);
  protected readonly readjustments = signal<readonly LeaseReadjustmentResponse[]>([]);
  protected readonly inspectionAttachments = signal<readonly AttachmentResponse[]>([]);

  // Mirrors key form values into signals for deterministic computed UI state
  protected readonly selectedDocumentType = signal<SignatureDocumentType>('LEASE_CONTRACT');
  protected readonly selectedLeaseId = signal<string | null>(null);
  protected readonly formVersion = signal(0);

  protected readonly form = this.fb.group({
    document_type: this.fb.nonNullable.control<SignatureDocumentType>('LEASE_CONTRACT', [
      Validators.required,
    ]),
    lease_id: this.fb.control<string | null>(null, [Validators.required]),
    readjustment_id: this.fb.control<string | null>(null),
    attachment_id: this.fb.control<string | null>(null),
    title: this.fb.nonNullable.control<string>('', [Validators.maxLength(200)]),
    expires_in_days: this.fb.nonNullable.control<number>(15, [
      Validators.required,
      Validators.min(1),
      Validators.max(90),
    ]),
    landlord_signer: this.fb.group({
      full_name: this.fb.nonNullable.control<string>('', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(160),
      ]),
      cpf: this.fb.nonNullable.control<string>('', [Validators.required, strictCpfValidator]),
      phone: this.fb.nonNullable.control<string>('', [
        Validators.required,
        brazilianPhoneValidator,
      ]),
      email: this.fb.nonNullable.control<string>('', [
        optionalTrimmedEmailValidator,
        Validators.maxLength(160),
      ]),
    }),
    additional_signers: this.fb.array<FormGroup>([]),
  });

  private wasVisible = false;
  private catalogSub: Subscription | null = null;
  private depSub: Subscription | null = null;
  private submitSub: Subscription | null = null;
  private copyResetTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly leaseOptions = computed<SelectOption<string>[]>(() => {
    const unitById = new Map(this.units().map((u) => [u.id, u]));
    const tenantById = new Map(this.tenants().map((t) => [t.id, t]));
    const filterUnitId = this.initialUnitId();

    const sorted = [...this.leases()].sort((a, b) => {
      if (filterUnitId) {
        const aMatches = a.unit_id === filterUnitId ? 0 : 1;
        const bMatches = b.unit_id === filterUnitId ? 0 : 1;
        if (aMatches !== bMatches) {
          return aMatches - bMatches;
        }
      }
      if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') {
        return -1;
      }
      if (a.status !== 'ACTIVE' && b.status === 'ACTIVE') {
        return 1;
      }
      return b.created_at.localeCompare(a.created_at);
    });

    const docType = this.selectedDocumentType();
    const envelopes = this.existingEnvelopes();

    return sorted.map((lease) => {
      const unitLabel =
        unitById.get(lease.unit_id)?.identifier ?? `Unidade ${lease.unit_id.slice(0, 6)}`;
      const tenantName = tenantById.get(lease.tenant_id)?.full_name ?? 'Inquilino';
      const statusLabel =
        lease.status === 'ACTIVE' ? 'Ativo' : lease.status === 'ENDED' ? 'Encerrado' : 'Cancelado';
      const blocking =
        docType === 'LEASE_CONTRACT'
          ? findBlockingEnvelope(
              envelopes,
              (env) => env.document_type === 'LEASE_CONTRACT' && env.lease_id === lease.id,
            )
          : null;
      const suffix =
        blocking?.status === 'COMPLETED'
          ? ' · Já assinado'
          : blocking
            ? ' · Assinatura em andamento'
            : '';
      return {
        label: `${unitLabel} · ${tenantName} (${statusLabel})${suffix}`,
        value: lease.id,
        disabled: Boolean(blocking),
      };
    });
  });

  protected readonly selectedLease = computed<LeaseResponse | null>(() => {
    const leaseId = this.selectedLeaseId();
    if (!leaseId) {
      return null;
    }
    return this.leases().find((l) => l.id === leaseId) ?? null;
  });

  protected readonly selectedTenant = computed<TenantResponse | null>(() => {
    const lease = this.selectedLease();
    if (!lease) {
      return null;
    }
    return this.tenants().find((t) => t.id === lease.tenant_id) ?? null;
  });

  protected readonly readjustmentOptions = computed<SelectOption<string>[]>(() => {
    const envelopes = this.existingEnvelopes();
    return this.readjustments().map((item) => {
      const blocking = findBlockingEnvelope(
        envelopes,
        (env) => env.document_type === 'READJUSTMENT_AMENDMENT' && env.readjustment_id === item.id,
      );
      const suffix =
        blocking?.status === 'COMPLETED'
          ? ' · Já assinado'
          : blocking
            ? ' · Assinatura em andamento'
            : '';
      return {
        label: `${formatYearMonthPtBr(item.effective_month)} · ${item.index_code} (${formatRateStringPtBr(item.applied_rate_percent)})${suffix}`,
        value: item.id,
        disabled: Boolean(blocking),
      };
    });
  });

  protected readonly attachmentOptions = computed<SelectOption<string>[]>(() => {
    const envelopes = this.existingEnvelopes();
    return this.inspectionAttachments().map((att) => {
      const catLabel =
        att.category === 'INSPECTION_IN' ? 'Vistoria de Entrada' : 'Vistoria de Saída';
      const blocking = findBlockingEnvelope(
        envelopes,
        (env) => env.document_type === 'INSPECTION_REPORT' && env.source_attachment_id === att.id,
      );
      const suffix =
        blocking?.status === 'COMPLETED'
          ? ' · Já assinado'
          : blocking
            ? ' · Assinatura em andamento'
            : '';
      return {
        label: `${att.file_name} (${catLabel})${suffix}`,
        value: att.id,
        disabled: Boolean(blocking),
      };
    });
  });

  protected readonly selectedBlockingEnvelope = computed<EnvelopeResponse | null>(() => {
    this.formVersion();
    const envelopes = this.existingEnvelopes();
    const docType = this.selectedDocumentType();
    const leaseId = this.selectedLeaseId();
    if (!leaseId) {
      return null;
    }

    if (docType === 'LEASE_CONTRACT') {
      return findBlockingEnvelope(
        envelopes,
        (env) => env.document_type === 'LEASE_CONTRACT' && env.lease_id === leaseId,
      );
    }

    if (docType === 'READJUSTMENT_AMENDMENT') {
      const readjustmentId = this.form.controls.readjustment_id.value;
      if (!readjustmentId) {
        return null;
      }
      return findBlockingEnvelope(
        envelopes,
        (env) =>
          env.document_type === 'READJUSTMENT_AMENDMENT' && env.readjustment_id === readjustmentId,
      );
    }

    const attachmentId = this.form.controls.attachment_id.value;
    if (!attachmentId) {
      return null;
    }
    return findBlockingEnvelope(
      envelopes,
      (env) =>
        env.document_type === 'INSPECTION_REPORT' && env.source_attachment_id === attachmentId,
    );
  });

  protected readonly hasDuplicateCpfs = computed<boolean>(() => {
    this.formVersion();
    const seen = new Set<string>();
    const landlordCpf = stripNonAsciiDigits(this.form.controls.landlord_signer.controls.cpf.value);
    if (landlordCpf.length === 11) {
      seen.add(landlordCpf);
    }

    const tenantCpf = stripNonAsciiDigits(this.selectedTenant()?.cpf);
    if (tenantCpf.length === 11) {
      if (seen.has(tenantCpf)) {
        return true;
      }
      seen.add(tenantCpf);
    }

    for (const group of this.additionalSignersArray.controls) {
      const cpfVal = stripNonAsciiDigits(String(group.get('cpf')?.value ?? ''));
      if (cpfVal.length === 11) {
        if (seen.has(cpfVal)) {
          return true;
        }
        seen.add(cpfVal);
      }
    }

    return false;
  });

  protected readonly totalSignersCount = computed<number>(() => {
    this.formVersion();
    return 2 + this.additionalSignersArray.length;
  });

  protected readonly createdSignersWithLinks = computed<SignerResponse[]>(() => {
    const envelope = this.createdEnvelope();
    if (!envelope?.signers) {
      return [];
    }
    return envelope.signers.filter((s) => Boolean(s.public_sign_url));
  });

  protected readonly dialogHeader = computed(() =>
    this.createdEnvelope()
      ? 'Envelope criado — Links públicos de assinatura'
      : 'Enviar para Assinatura Eletrônica',
  );

  constructor() {
    this.form.valueChanges.subscribe(() => {
      this.formVersion.update((v) => v + 1);
    });

    effect(() => {
      const open = this.visible();
      if (open && !this.wasVisible) {
        this.wasVisible = true;
        untracked(() => this.initializeModal());
      } else if (!open && this.wasVisible) {
        this.wasVisible = false;
        untracked(() => this.cancelInFlightRequests());
      }
    });

    this.destroyRef.onDestroy(() => {
      this.cancelInFlightRequests();
      if (this.copyResetTimer) {
        clearTimeout(this.copyResetTimer);
      }
    });
  }

  get additionalSignersArray(): FormArray<FormGroup> {
    return this.form.controls.additional_signers;
  }

  protected onDialogVisibleChange(nextVisible: boolean): void {
    this.visibleChange.emit(nextVisible);
  }

  protected onDocumentTypeChange(type: SignatureDocumentType): void {
    this.selectedDocumentType.set(type);
    this.applyDocumentTypeValidators(type);
    this.form.controls.readjustment_id.setValue(null);
    this.form.controls.attachment_id.setValue(null);
    this.submitError.set(null);

    const leaseId = this.form.controls.lease_id.value;
    if (leaseId) {
      this.loadDependenciesForSelection(type, leaseId);
    } else {
      this.readjustments.set([]);
      this.inspectionAttachments.set([]);
    }
  }

  protected onLeaseChange(leaseId: string | null): void {
    this.selectedLeaseId.set(leaseId);
    this.form.controls.readjustment_id.setValue(null);
    this.form.controls.attachment_id.setValue(null);
    this.submitError.set(null);

    if (leaseId) {
      this.loadDependenciesForSelection(this.form.controls.document_type.value, leaseId);
    } else {
      this.readjustments.set([]);
      this.inspectionAttachments.set([]);
    }
  }

  protected addAdditionalSigner(): void {
    if (this.additionalSignersArray.length >= MAX_ADDITIONAL_SIGNERS) {
      return;
    }

    this.additionalSignersArray.push(
      this.fb.group({
        role: this.fb.nonNullable.control<'GUARANTOR' | 'WITNESS'>('GUARANTOR', [
          Validators.required,
        ]),
        full_name: this.fb.nonNullable.control<string>('', [
          Validators.required,
          Validators.minLength(2),
          Validators.maxLength(160),
        ]),
        cpf: this.fb.nonNullable.control<string>('', [Validators.required, strictCpfValidator]),
        phone: this.fb.nonNullable.control<string>('', [
          Validators.required,
          brazilianPhoneValidator,
        ]),
        email: this.fb.nonNullable.control<string>('', [
          optionalTrimmedEmailValidator,
          Validators.maxLength(160),
        ]),
      }),
    );
    this.formVersion.update((v) => v + 1);
  }

  protected removeAdditionalSigner(index: number): void {
    this.additionalSignersArray.removeAt(index);
    this.formVersion.update((v) => v + 1);
  }

  protected formatLandlordCpf(): void {
    const ctrl = this.form.controls.landlord_signer.controls.cpf;
    const formatted = formatSignatureCpf(ctrl.value);
    if (formatted !== ctrl.value) {
      ctrl.setValue(formatted);
    }
  }

  protected formatLandlordPhone(): void {
    const ctrl = this.form.controls.landlord_signer.controls.phone;
    const formatted = formatSignaturePhoneBr(ctrl.value);
    if (formatted !== ctrl.value) {
      ctrl.setValue(formatted);
    }
  }

  protected formatAdditionalCpf(index: number): void {
    const ctrl = this.additionalSignersArray.at(index)?.get('cpf');
    if (!ctrl) {
      return;
    }
    const formatted = formatSignatureCpf(String(ctrl.value ?? ''));
    if (formatted !== ctrl.value) {
      ctrl.setValue(formatted);
    }
  }

  protected formatAdditionalPhone(index: number): void {
    const ctrl = this.additionalSignersArray.at(index)?.get('phone');
    if (!ctrl) {
      return;
    }
    const formatted = formatSignaturePhoneBr(String(ctrl.value ?? ''));
    if (formatted !== ctrl.value) {
      ctrl.setValue(formatted);
    }
  }

  protected isControlInvalid(control: AbstractControl | null): boolean {
    return Boolean(control && control.invalid && (control.dirty || control.touched));
  }

  protected submit(): void {
    this.submitError.set(null);
    this.form.markAllAsTouched();

    if (
      this.form.invalid ||
      this.hasDuplicateCpfs() ||
      this.selectedBlockingEnvelope() !== null ||
      this.submitting()
    ) {
      return;
    }

    const raw = this.form.getRawValue();
    if (!raw.lease_id) {
      return;
    }

    const additionalSigners: AdditionalSignerInput[] = this.additionalSignersArray.controls.map(
      (group) => {
        const email = String(group.get('email')?.value ?? '').trim();
        const item: AdditionalSignerInput = {
          role: group.get('role')?.value as 'GUARANTOR' | 'WITNESS',
          full_name: String(group.get('full_name')?.value ?? '').trim(),
          cpf: stripNonAsciiDigits(String(group.get('cpf')?.value ?? '')),
          phone: stripNonAsciiDigits(String(group.get('phone')?.value ?? '')),
        };
        if (email) {
          item.email = email;
        }
        return item;
      },
    );

    const landlordEmail = raw.landlord_signer.email.trim();
    const request: CreateEnvelopeRequest = {
      document_type: raw.document_type,
      lease_id: raw.lease_id,
      expires_in_days: raw.expires_in_days,
      landlord_signer: {
        full_name: raw.landlord_signer.full_name.trim(),
        cpf: stripNonAsciiDigits(raw.landlord_signer.cpf),
        phone: stripNonAsciiDigits(raw.landlord_signer.phone),
        ...(landlordEmail ? { email: landlordEmail } : {}),
      },
      ...(raw.document_type === 'READJUSTMENT_AMENDMENT' && raw.readjustment_id
        ? { readjustment_id: raw.readjustment_id }
        : {}),
      ...(raw.document_type === 'INSPECTION_REPORT' && raw.attachment_id
        ? { attachment_id: raw.attachment_id }
        : {}),
      ...(raw.title.trim() ? { title: raw.title.trim() } : {}),
      ...(additionalSigners.length > 0 ? { additional_signers: additionalSigners } : {}),
    };

    this.submitting.set(true);
    this.submitSub?.unsubscribe();
    this.submitSub = this.signatureApi
      .createEnvelope(request)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (envelope) => {
          this.createdEnvelope.set(envelope);
          this.created.emit(envelope);
          this.messageService.add({
            severity: 'success',
            summary: 'Envelope criado',
            detail: 'Envelope de assinatura eletrônica criado com sucesso.',
          });
        },
        error: (err: unknown) => {
          this.submitError.set(mapSignatureError(err));
        },
      });
  }

  protected async copySignerLink(signer: SignerResponse): Promise<void> {
    const url = signer.public_sign_url;
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      this.copiedSignerId.set(signer.id);
      if (this.copyResetTimer) {
        clearTimeout(this.copyResetTimer);
      }
      this.copyResetTimer = setTimeout(() => {
        this.copiedSignerId.set(null);
      }, 2500);
    } catch {
      this.messageService.add({
        severity: 'warn',
        summary: 'Não foi possível copiar',
        detail: 'Selecione o link manualmente para copiar.',
      });
    }
  }

  protected goToCreatedEnvelope(): void {
    const envelope = this.createdEnvelope();
    this.visibleChange.emit(false);
    if (envelope) {
      void this.router.navigate(['/signatures', envelope.id]);
    }
  }

  protected goToBlockingEnvelope(): void {
    const envelope = this.selectedBlockingEnvelope();
    this.visibleChange.emit(false);
    if (envelope) {
      void this.router.navigate(['/signatures', envelope.id]);
    }
  }

  private initializeModal(): void {
    this.createdEnvelope.set(null);
    this.submitError.set(null);
    this.copiedSignerId.set(null);
    this.readjustments.set([]);
    this.inspectionAttachments.set([]);

    const docType: SignatureDocumentType = this.initialDocumentType() ?? 'LEASE_CONTRACT';
    const leaseId = this.initialLeaseId() ?? null;
    const readjustmentId = this.initialReadjustmentId() ?? null;
    const attachmentId = this.initialAttachmentId() ?? null;
    const staffUser = this.authStore.user();

    this.additionalSignersArray.clear();
    this.form.reset({
      document_type: docType,
      lease_id: leaseId,
      readjustment_id: readjustmentId,
      attachment_id: attachmentId,
      title: '',
      expires_in_days: 15,
      landlord_signer: {
        full_name: staffUser?.name ?? '',
        cpf: '',
        phone: '',
        email: staffUser?.email ?? '',
      },
    });
    this.selectedDocumentType.set(docType);
    this.selectedLeaseId.set(leaseId);
    this.applyDocumentTypeValidators(docType);
    this.formVersion.update((v) => v + 1);

    this.loadingCatalog.set(true);
    this.catalogSub?.unsubscribe();
    this.catalogSub = forkJoin({
      leases: this.leasesService
        .listLeases(null, 100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      units: this.propertiesService
        .listAllUnits(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      tenants: this.tenantsService
        .listTenants('', 100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      envelopes: this.signatureApi
        .listEnvelopes({ limit: 100, offset: 0 })
        .pipe(catchError(() => of({ data: [], total: 0, limit: 100, offset: 0 }))),
    })
      .pipe(finalize(() => this.loadingCatalog.set(false)))
      .subscribe({
        next: ({ leases, units, tenants, envelopes }) => {
          this.leases.set(leases.data);
          this.units.set(units.data);
          this.tenants.set(tenants.data);
          this.existingEnvelopes.set(envelopes.data ?? []);

          let effectiveLeaseId = leaseId;
          const unitId = this.initialUnitId();
          if (!effectiveLeaseId && unitId) {
            const unitLeases = leases.data.filter((l) => l.unit_id === unitId);
            const preferred = unitLeases.find((l) => l.status === 'ACTIVE') ?? unitLeases[0];
            if (preferred) {
              effectiveLeaseId = preferred.id;
              this.form.controls.lease_id.setValue(effectiveLeaseId);
              this.selectedLeaseId.set(effectiveLeaseId);
            }
          }

          if (effectiveLeaseId) {
            this.loadDependenciesForSelection(
              docType,
              effectiveLeaseId,
              readjustmentId,
              attachmentId,
            );
          }
        },
      });
  }

  private applyDocumentTypeValidators(type: SignatureDocumentType): void {
    const readjCtrl = this.form.controls.readjustment_id;
    const attCtrl = this.form.controls.attachment_id;

    readjCtrl.setValidators(type === 'READJUSTMENT_AMENDMENT' ? [Validators.required] : []);
    attCtrl.setValidators(type === 'INSPECTION_REPORT' ? [Validators.required] : []);
    readjCtrl.updateValueAndValidity({ emitEvent: false });
    attCtrl.updateValueAndValidity({ emitEvent: false });
  }

  private loadDependenciesForSelection(
    docType: SignatureDocumentType,
    leaseId: string,
    preselectedReadjustmentId: string | null = null,
    preselectedAttachmentId: string | null = null,
  ): void {
    this.depSub?.unsubscribe();

    if (docType === 'READJUSTMENT_AMENDMENT') {
      this.inspectionAttachments.set([]);
      this.loadingDependencies.set(true);
      this.depSub = this.leasesService
        .listReadjustments(leaseId)
        .pipe(
          catchError(() => of({ data: [] })),
          finalize(() => this.loadingDependencies.set(false)),
        )
        .subscribe({
          next: (res) => {
            this.readjustments.set(res.data);
            if (
              preselectedReadjustmentId &&
              res.data.some((item) => item.id === preselectedReadjustmentId)
            ) {
              this.form.controls.readjustment_id.setValue(preselectedReadjustmentId);
            }
          },
        });
      return;
    }

    if (docType === 'INSPECTION_REPORT') {
      this.readjustments.set([]);
      const lease = this.leases().find((item) => item.id === leaseId);
      const unitId = lease?.unit_id ?? this.initialUnitId();
      if (!unitId) {
        this.inspectionAttachments.set([]);
        return;
      }

      this.loadingDependencies.set(true);
      this.depSub = this.propertiesService
        .listUnitAttachments(unitId)
        .pipe(
          catchError(() => of({ data: [] })),
          finalize(() => this.loadingDependencies.set(false)),
        )
        .subscribe({
          next: (res) => {
            const pdfInspections = res.data.filter(
              (att) =>
                att.content_type === 'application/pdf' &&
                (att.category === 'INSPECTION_IN' || att.category === 'INSPECTION_OUT'),
            );
            this.inspectionAttachments.set(pdfInspections);
            if (
              preselectedAttachmentId &&
              pdfInspections.some((att) => att.id === preselectedAttachmentId)
            ) {
              this.form.controls.attachment_id.setValue(preselectedAttachmentId);
            }
          },
        });
      return;
    }

    this.readjustments.set([]);
    this.inspectionAttachments.set([]);
  }

  private cancelInFlightRequests(): void {
    this.catalogSub?.unsubscribe();
    this.catalogSub = null;
    this.depSub?.unsubscribe();
    this.depSub = null;
    this.submitSub?.unsubscribe();
    this.submitSub = null;
  }
}
