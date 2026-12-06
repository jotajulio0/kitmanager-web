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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AccordionModule } from 'primeng/accordion';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { catchError, debounceTime, distinctUntilChanged, finalize, forkJoin, of } from 'rxjs';
import {
  AttachmentResponse,
  TenantHistoryResponse,
  TenantResponse,
} from '../../core/api/api-types';
import { parseProblemDetail } from '../../core/api/problem-detail.util';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  attachmentCategoryLabel,
  formatFileSize,
  validateAttachmentFile,
} from '../../core/utils/attachment.util';
import { buildWhatsAppChargeUrl } from '../../core/utils/whatsapp.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { CpfCnpjPipe } from '../../shared/pipes/cpf-cnpj.pipe';
import { PhoneBrPipe } from '../../shared/pipes/phone-br.pipe';
import { TenantFormDialogComponent } from './tenant-form-dialog.component';
import { TenantPortalAccessPanelComponent } from './tenant-portal-access-panel.component';
import { TenantDocumentCategory, TenantsService } from './tenants.service';

interface DocCategoryOption {
  label: string;
  value: TenantDocumentCategory;
}

@Component({
  selector: 'km-tenants-page',
  imports: [
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    AccordionModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    ProgressBarModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    HasRoleDirective,
    CentsToBrlPipe,
    CpfCnpjPipe,
    PhoneBrPipe,
    KmEmptyStateComponent,
    KmStatusPillComponent,
    TenantFormDialogComponent,
    TenantPortalAccessPanelComponent,
  ],
  templateUrl: './tenants-page.component.html',
  styleUrl: './tenants-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantsPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly tenantsService = inject(TenantsService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly searchControl = new FormControl('', { nonNullable: true });

  protected readonly loadingList = signal(true);
  protected readonly loadingDetail = signal(false);
  protected readonly tenants = signal<readonly TenantResponse[]>([]);
  protected readonly selectedTenantId = signal<string | null>(null);
  protected readonly tenantHistory = signal<TenantHistoryResponse | null>(null);
  protected readonly documents = signal<readonly AttachmentResponse[]>([]);

  // Create/Edit Dialog
  protected readonly formDialogVisible = signal(false);
  protected readonly editingTenant = signal<TenantResponse | null>(null);

  // Documents Upload
  protected readonly docCategory = signal<TenantDocumentCategory>('ID_DOCUMENT');
  protected readonly uploadingDoc = signal(false);
  protected readonly uploadProgress = signal(0);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly openingAttachmentId = signal<string | null>(null);

  // LGPD Strict Confirmation Dialog (ADMIN only)
  protected readonly lgpdDialogVisible = signal(false);
  protected readonly lgpdConfirmText = signal('');
  protected readonly anonymizing = signal(false);

  protected readonly allowedAccept = ALLOWED_ATTACHMENT_ACCEPT;
  protected readonly formatFileSize = formatFileSize;
  protected readonly attachmentCategoryLabel = attachmentCategoryLabel;

  protected readonly docCategoryOptions: DocCategoryOption[] = [
    { label: 'Documento de Identidade (RG / CNH)', value: 'ID_DOCUMENT' },
    { label: 'Comprovante de Renda', value: 'INCOME_PROOF' },
  ];

  protected readonly selectedTenant = computed(() => {
    const id = this.selectedTenantId();
    if (!id) {
      return null;
    }
    return this.tenants().find((t) => t.id === id) ?? null;
  });

  protected readonly canConfirmLgpd = computed(
    () => this.lgpdConfirmText().trim().toUpperCase() === 'ANONIMIZAR' && !this.anonymizing()
  );

  ngOnInit(): void {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => this.loadTenants(term));

    const focusTenantId = this.route.snapshot.queryParamMap.get('tenantId');
    this.loadTenants('', focusTenantId);
  }

  protected loadTenants(search: string, preserveTenantId?: string | null): void {
    this.loadingList.set(true);
    this.tenantsService
      .listTenants(search, 100, 0)
      .pipe(finalize(() => this.loadingList.set(false)))
      .subscribe({
        next: (res) => {
          this.tenants.set(res.data);
          const preferredId = preserveTenantId ?? this.selectedTenantId();
          const target =
            (preferredId && res.data.find((t) => t.id === preferredId)) || res.data[0] || null;
          if (target) {
            this.selectTenant(target);
          } else {
            this.selectedTenantId.set(null);
            this.tenantHistory.set(null);
            this.documents.set([]);
          }
        },
      });
  }

  protected selectTenant(tenant: TenantResponse): void {
    this.selectedTenantId.set(tenant.id);
    this.uploadError.set(null);
    this.loadTenantDetails(tenant.id);
  }

  protected getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return 'IN';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  protected getWhatsAppUrl(tenant: TenantResponse): string {
    return buildWhatsAppChargeUrl(
      tenant.phone,
      `Olá, ${tenant.full_name}! Tudo bem? Entro em contato sobre sua locação.`
    );
  }

  protected openNewTenantDialog(): void {
    this.editingTenant.set(null);
    this.formDialogVisible.set(true);
  }

  protected openEditTenantDialog(tenant: TenantResponse): void {
    this.editingTenant.set(tenant);
    this.formDialogVisible.set(true);
  }

  protected onTenantSaved(saved: TenantResponse): void {
    this.loadTenants(this.searchControl.value, saved.id);
  }

  protected confirmDeleteTenant(tenant: TenantResponse): void {
    this.confirmationService.confirm({
      header: 'Excluir inquilino',
      message: `Deseja excluir "${tenant.full_name}"? Só é possível excluir inquilinos sem contratos ativos ou faturas em aberto.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.tenantsService.deleteTenant(tenant.id).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Inquilino excluído',
              detail: `${tenant.full_name} foi removido.`,
            });
            this.loadTenants(this.searchControl.value, null);
          },
          error: (err: unknown) => {
            const problem = parseProblemDetail(err);
            this.messageService.add({
              severity: problem.status === 409 ? 'warn' : 'error',
              summary: problem.status === 409 ? 'Exclusão bloqueada' : problem.title,
              detail:
                problem.status === 409
                  ? 'Não é possível excluir um inquilino com contratos ativos ou faturas em aberto.'
                  : problem.detail,
              life: 6000,
            });
          },
        });
      },
    });
  }

  protected onDocumentSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0] ?? null;
    if (inputEl) {
      inputEl.value = '';
    }

    const tenant = this.selectedTenant();
    if (!tenant || !file) {
      return;
    }

    const validationError = validateAttachmentFile(file);
    if (validationError) {
      this.uploadError.set(validationError);
      return;
    }

    this.uploadError.set(null);
    this.uploadingDoc.set(true);
    this.uploadProgress.set(10);

    this.tenantsService
      .uploadTenantDocument(tenant.id, file, this.docCategory())
      .pipe(finalize(() => this.uploadingDoc.set(false)))
      .subscribe({
        next: (evt) => {
          if (evt.type === 'progress') {
            this.uploadProgress.set(evt.percent);
          } else {
            this.uploadProgress.set(100);
            this.documents.update((list) => [evt.attachment, ...list]);
            this.messageService.add({
              severity: 'success',
              summary: 'Documento enviado',
              detail: `${evt.attachment.file_name} armazenado com segurança.`,
            });
          }
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          this.uploadError.set(problem.detail);
        },
      });
  }

  protected openDocument(doc: AttachmentResponse): void {
    this.openingAttachmentId.set(doc.id);
    this.tenantsService
      .openAttachment(doc)
      .pipe(finalize(() => this.openingAttachmentId.set(null)))
      .subscribe();
  }

  protected openLgpdDialog(): void {
    this.lgpdConfirmText.set('');
    this.lgpdDialogVisible.set(true);
  }

  protected confirmLgpdAnonymization(): void {
    const tenant = this.selectedTenant();
    if (!tenant || !this.canConfirmLgpd()) {
      return;
    }

    this.anonymizing.set(true);
    this.tenantsService
      .anonymizeTenant(tenant.id)
      .pipe(finalize(() => this.anonymizing.set(false)))
      .subscribe({
        next: (updated) => {
          this.lgpdDialogVisible.set(false);
          this.messageService.add({
            severity: 'success',
            summary: 'Dados anonimizados (LGPD)',
            detail: 'Os dados pessoais e documentos de identidade foram removidos permanentemente.',
          });
          this.tenants.update((list) => list.map((t) => (t.id === updated.id ? updated : t)));
          this.loadTenantDetails(updated.id);
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          this.messageService.add({
            severity: problem.status === 409 ? 'warn' : 'error',
            summary: problem.status === 409 ? 'Anonimização indisponível' : problem.title,
            detail:
              problem.status === 409
                ? 'A anonimização LGPD só é permitida quando não há contratos ativos nem faturas em aberto.'
                : problem.detail,
            life: 6000,
          });
        },
      });
  }

  private loadTenantDetails(tenantId: string): void {
    this.loadingDetail.set(true);
    forkJoin({
      history: this.tenantsService.getTenantHistory(tenantId).pipe(catchError(() => of(null))),
      docs: this.tenantsService
        .listTenantDocuments(tenantId)
        .pipe(catchError(() => of({ data: [] }))),
    })
      .pipe(finalize(() => this.loadingDetail.set(false)))
      .subscribe({
        next: ({ history, docs }) => {
          this.tenantHistory.set(history);
          this.documents.set(docs.data);
        },
      });
  }
}
