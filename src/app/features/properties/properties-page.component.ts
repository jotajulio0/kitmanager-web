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
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import {
  AttachmentResponse,
  PropertyResponse,
  UnitResponse,
  UnitStatus,
} from '../../core/api/api-types';
import { parseProblemDetail } from '../../core/api/problem-detail.util';
import { SignatureApiService } from '../../core/signatures/signature-api.service';
import { EnvelopeResponse } from '../../core/signatures/signature.models';
import { findBlockingEnvelope } from '../../core/signatures/signature.utils';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  attachmentCategoryLabel,
  formatFileSize,
  validateAttachmentFile,
} from '../../core/utils/attachment.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { PropertiesService, UnitAttachmentCategory } from './properties.service';
import { PropertyFormDialogComponent } from './property-form-dialog.component';
import { UnitFormDialogComponent } from './unit-form-dialog.component';
import { CreateEnvelopeModalComponent } from '../signatures/create-envelope-modal.component';

type UnitStatusFilter = 'ALL' | UnitStatus;

interface FilterOption {
  label: string;
  value: UnitStatusFilter;
}

interface CategoryOption {
  label: string;
  value: UnitAttachmentCategory;
}

@Component({
  selector: 'km-properties-page',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    ProgressBarModule,
    SelectModule,
    SelectButtonModule,
    SkeletonModule,
    TooltipModule,
    HasRoleDirective,
    CentsToBrlPipe,
    KmEmptyStateComponent,
    KmStatusPillComponent,
    PropertyFormDialogComponent,
    UnitFormDialogComponent,
    CreateEnvelopeModalComponent,
  ],
  templateUrl: './properties-page.component.html',
  styleUrl: './properties-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertiesPageComponent implements OnInit {
  private readonly propertiesService = inject(PropertiesService);
  private readonly signatureApi = inject(SignatureApiService);
  private readonly router = inject(Router);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly loadingUnits = signal(false);
  protected readonly properties = signal<readonly PropertyResponse[]>([]);
  protected readonly allUnits = signal<readonly UnitResponse[]>([]);
  protected readonly selectedPropertyId = signal<string | null>(null);
  protected readonly propertySearch = signal('');
  protected readonly unitStatusFilter = signal<UnitStatusFilter>('ALL');

  // Dialogs
  protected readonly propertyDialogVisible = signal(false);
  protected readonly editingProperty = signal<PropertyResponse | null>(null);
  protected readonly unitDialogVisible = signal(false);
  protected readonly editingUnit = signal<UnitResponse | null>(null);

  // Unit Drawer & Attachments
  protected readonly drawerVisible = signal(false);
  protected readonly selectedUnit = signal<UnitResponse | null>(null);
  protected readonly loadingAttachments = signal(false);
  protected readonly unitAttachments = signal<readonly AttachmentResponse[]>([]);
  protected readonly uploadCategory = signal<UnitAttachmentCategory>('INSPECTION_IN');
  protected readonly uploading = signal(false);
  protected readonly uploadProgress = signal(0);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly openingAttachmentId = signal<string | null>(null);
  protected readonly signInspectionModalVisible = signal(false);
  protected readonly signingInspectionAttachmentId = signal<string | null>(null);
  protected readonly inspectionEnvelopes = signal<readonly EnvelopeResponse[]>([]);

  protected readonly allowedAccept = ALLOWED_ATTACHMENT_ACCEPT;
  protected readonly formatFileSize = formatFileSize;
  protected readonly attachmentCategoryLabel = attachmentCategoryLabel;

  protected readonly statusFilterOptions: FilterOption[] = [
    { label: 'Todas', value: 'ALL' },
    { label: 'Disponíveis', value: 'AVAILABLE' },
    { label: 'Ocupadas', value: 'OCCUPIED' },
    { label: 'Aviso prévio', value: 'NOTICE_PERIOD' },
    { label: 'Manutenção', value: 'MAINTENANCE' },
    { label: 'Reservadas', value: 'RESERVED' },
  ];

  protected readonly attachmentCategoryOptions: CategoryOption[] = [
    { label: 'Vistoria de Entrada', value: 'INSPECTION_IN' },
    { label: 'Vistoria de Saída', value: 'INSPECTION_OUT' },
    { label: 'Outro Documento', value: 'OTHER' },
  ];

  protected readonly unitCountByProperty = computed(() => {
    const counts = new Map<string, number>();
    for (const unit of this.allUnits()) {
      counts.set(unit.property_id, (counts.get(unit.property_id) ?? 0) + 1);
    }
    return counts;
  });

  protected readonly filteredProperties = computed(() => {
    const term = this.propertySearch().trim().toLowerCase();
    const list = this.properties();
    if (!term) {
      return list;
    }
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.city.toLowerCase().includes(term) ||
        p.neighborhood.toLowerCase().includes(term),
    );
  });

  protected readonly selectedProperty = computed(() => {
    const id = this.selectedPropertyId();
    if (!id) {
      return null;
    }
    return this.properties().find((p) => p.id === id) ?? null;
  });

  protected readonly selectedPropertyUnits = computed(() => {
    const propertyId = this.selectedPropertyId();
    if (!propertyId) {
      return [];
    }
    const filter = this.unitStatusFilter();
    return this.allUnits()
      .filter((u) => u.property_id === propertyId && (filter === 'ALL' || u.status === filter))
      .sort((a, b) => a.identifier.localeCompare(b.identifier, 'pt-BR', { numeric: true }));
  });

  ngOnInit(): void {
    this.loadWorkspace();
  }

  protected loadWorkspace(preservePropertyId?: string | null): void {
    this.loading.set(true);
    forkJoin({
      props: this.propertiesService.listProperties(100, 0),
      units: this.propertiesService
        .listAllUnits(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ props, units }) => {
          this.properties.set(props.data);
          this.allUnits.set(units.data);

          const preferredId = preservePropertyId ?? this.selectedPropertyId();
          const hasPreferred = preferredId && props.data.some((p) => p.id === preferredId);
          this.selectedPropertyId.set(hasPreferred ? preferredId : (props.data[0]?.id ?? null));
        },
      });
  }

  protected selectProperty(property: PropertyResponse): void {
    this.selectedPropertyId.set(property.id);
    this.unitStatusFilter.set('ALL');
  }

  protected getUnitCount(propertyId: string): number {
    return this.unitCountByProperty().get(propertyId) ?? 0;
  }

  protected openNewPropertyDialog(): void {
    this.editingProperty.set(null);
    this.propertyDialogVisible.set(true);
  }

  protected openEditPropertyDialog(property: PropertyResponse): void {
    this.editingProperty.set(property);
    this.propertyDialogVisible.set(true);
  }

  protected onPropertySaved(saved: PropertyResponse): void {
    this.loadWorkspace(saved.id);
  }

  protected confirmDeleteProperty(property: PropertyResponse): void {
    this.confirmationService.confirm({
      header: 'Excluir empreendimento',
      message: `Deseja excluir "${property.name}"? Esta ação só é permitida se não houver contratos ativos nas unidades.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.propertiesService.deleteProperty(property.id).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Empreendimento excluído',
              detail: `${property.name} foi removido.`,
            });
            this.loadWorkspace(null);
          },
          error: (err: unknown) => {
            const problem = parseProblemDetail(err);
            this.messageService.add({
              severity: problem.status === 409 ? 'warn' : 'error',
              summary: problem.status === 409 ? 'Não é possível excluir' : problem.title,
              detail:
                problem.status === 409
                  ? 'Este empreendimento possui unidades com contratos ativos. Encerre os contratos antes de excluir.'
                  : problem.detail,
              life: 6000,
            });
          },
        });
      },
    });
  }

  protected openNewUnitDialog(): void {
    this.editingUnit.set(null);
    this.unitDialogVisible.set(true);
  }

  protected openEditUnitDialog(unit: UnitResponse): void {
    this.editingUnit.set(unit);
    this.unitDialogVisible.set(true);
  }

  protected onUnitSaved(savedUnit: UnitResponse): void {
    this.allUnits.update((current) => {
      const idx = current.findIndex((u) => u.id === savedUnit.id);
      if (idx >= 0) {
        const next = [...current];
        next[idx] = savedUnit;
        return next;
      }
      return [...current, savedUnit];
    });
    if (this.selectedUnit()?.id === savedUnit.id) {
      this.selectedUnit.set(savedUnit);
    }
  }

  protected openUnitDrawer(unit: UnitResponse): void {
    this.selectedUnit.set(unit);
    this.drawerVisible.set(true);
    this.uploadError.set(null);
    this.loadUnitAttachments(unit.id);
  }

  protected confirmDeleteUnit(unit: UnitResponse): void {
    this.confirmationService.confirm({
      header: 'Excluir unidade',
      message: `Deseja excluir a unidade "${unit.identifier}"?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.propertiesService.deleteUnit(unit.id).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Unidade excluída',
              detail: `${unit.identifier} foi removida.`,
            });
            this.allUnits.update((list) => list.filter((u) => u.id !== unit.id));
            this.drawerVisible.set(false);
            this.selectedUnit.set(null);
          },
          error: (err: unknown) => {
            const problem = parseProblemDetail(err);
            this.messageService.add({
              severity: problem.status === 409 ? 'warn' : 'error',
              summary: problem.status === 409 ? 'Unidade com contrato ativo' : problem.title,
              detail:
                problem.status === 409
                  ? 'Não é possível excluir uma unidade vinculada a um contrato ativo.'
                  : problem.detail,
            });
          },
        });
      },
    });
  }

  protected onAttachmentSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0] ?? null;
    if (inputEl) {
      inputEl.value = '';
    }

    const unit = this.selectedUnit();
    if (!unit || !file) {
      return;
    }

    const validationError = validateAttachmentFile(file);
    if (validationError) {
      this.uploadError.set(validationError);
      return;
    }

    this.uploadError.set(null);
    this.uploading.set(true);
    this.uploadProgress.set(10);

    this.propertiesService
      .uploadUnitAttachment(unit.id, file, this.uploadCategory())
      .pipe(finalize(() => this.uploading.set(false)))
      .subscribe({
        next: (evt) => {
          if (evt.type === 'progress') {
            this.uploadProgress.set(evt.percent);
          } else {
            this.uploadProgress.set(100);
            this.unitAttachments.update((list) => [evt.attachment, ...list]);
            this.messageService.add({
              severity: 'success',
              summary: 'Anexo enviado',
              detail: `${evt.attachment.file_name} adicionado à unidade.`,
            });
          }
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          this.uploadError.set(problem.detail);
        },
      });
  }

  protected isSignableInspectionPdf(attachment: AttachmentResponse): boolean {
    return (
      attachment.content_type === 'application/pdf' &&
      (attachment.category === 'INSPECTION_IN' || attachment.category === 'INSPECTION_OUT')
    );
  }

  protected openSignInspectionModal(attachment: AttachmentResponse): void {
    this.signingInspectionAttachmentId.set(attachment.id);
    this.signInspectionModalVisible.set(true);
  }

  protected getInspectionBlockingEnvelope(attachmentId: string): EnvelopeResponse | null {
    return findBlockingEnvelope(
      this.inspectionEnvelopes(),
      (env) =>
        env.document_type === 'INSPECTION_REPORT' && env.source_attachment_id === attachmentId,
    );
  }

  protected openEnvelopeDetail(envelopeId: string): void {
    this.drawerVisible.set(false);
    void this.router.navigate(['/signatures', envelopeId]);
  }

  protected onInspectionEnvelopeCreated(created: EnvelopeResponse): void {
    this.inspectionEnvelopes.update((list) => [created, ...list.filter((e) => e.id !== created.id)]);
  }

  protected openAttachment(attachment: AttachmentResponse): void {
    this.openingAttachmentId.set(attachment.id);
    this.propertiesService
      .openAttachment(attachment)
      .pipe(finalize(() => this.openingAttachmentId.set(null)))
      .subscribe();
  }

  private loadUnitAttachments(unitId: string): void {
    this.loadingAttachments.set(true);
    this.unitAttachments.set([]);
    this.propertiesService
      .listUnitAttachments(unitId)
      .pipe(finalize(() => this.loadingAttachments.set(false)))
      .subscribe({
        next: (res) => {
          this.unitAttachments.set(res.data);
          if (res.data.some((att) => this.isSignableInspectionPdf(att))) {
            this.signatureApi
              .listEnvelopes({ document_type: 'INSPECTION_REPORT', limit: 100, offset: 0 })
              .pipe(catchError(() => of({ data: [], total: 0, limit: 100, offset: 0 })))
              .subscribe({
                next: (envRes) => this.inspectionEnvelopes.set(envRes.data ?? []),
              });
          } else {
            this.inspectionEnvelopes.set([]);
          }
        },
      });
  }
}
