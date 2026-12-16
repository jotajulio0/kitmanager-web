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
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import {
  AttachmentResponse,
  PropertyResponse,
  TicketAttachmentResponse,
  TicketPriority,
  TicketResponse,
  TicketStatus,
  UnitResponse,
} from '../../core/api/api-types';
import { parseProblemDetail } from '../../core/api/problem-detail.util';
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
import { PropertiesService } from '../properties/properties.service';
import { CompleteTicketDialogComponent } from './complete-ticket-dialog.component';
import { MaintenanceService } from './maintenance.service';
import { TicketFormDialogComponent } from './ticket-form-dialog.component';

type StatusTab = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'ALL';

@Component({
  selector: 'km-maintenance-page',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    ProgressBarModule,
    SelectModule,
    SkeletonModule,
    HasRoleDirective,
    CentsToBrlPipe,
    KmEmptyStateComponent,
    KmStatusPillComponent,
    TicketFormDialogComponent,
    CompleteTicketDialogComponent,
  ],
  templateUrl: './maintenance-page.component.html',
  styleUrl: './maintenance-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenancePageComponent implements OnInit {
  private readonly maintenanceService = inject(MaintenanceService);
  private readonly propertiesService = inject(PropertiesService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly tickets = signal<readonly TicketResponse[]>([]);
  protected readonly properties = signal<readonly PropertyResponse[]>([]);
  protected readonly units = signal<readonly UnitResponse[]>([]);

  // Filters & Selection
  protected readonly statusTab = signal<StatusTab>('OPEN');
  protected readonly priorityFilter = signal<TicketPriority | null>(null);
  protected readonly selectedTicketId = signal<string | null>(null);

  // Dialogs & Transitions
  protected readonly formDialogVisible = signal(false);
  protected readonly editingTicket = signal<TicketResponse | null>(null);
  protected readonly completeDialogVisible = signal(false);
  protected readonly transitioning = signal(false);

  // Ticket Attachments (via OpenAPI /tickets/{id}/attachments — ADMIN, MANAGER, VIEWER)
  protected readonly loadingTicketAttachments = signal(false);
  protected readonly ticketAttachments = signal<readonly TicketAttachmentResponse[]>([]);
  protected readonly ticketAttachmentsError = signal<string | null>(null);

  // Linked Unit Photos (via OpenAPI /units/{id}/attachments)
  protected readonly loadingPhotos = signal(false);
  protected readonly unitPhotos = signal<readonly AttachmentResponse[]>([]);
  protected readonly uploadingPhoto = signal(false);
  protected readonly uploadProgress = signal(0);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly openingAttachmentId = signal<string | null>(null);

  protected readonly allowedAccept = ALLOWED_ATTACHMENT_ACCEPT;
  protected readonly formatFileSize = formatFileSize;
  protected readonly attachmentCategoryLabel = attachmentCategoryLabel;

  protected readonly statusTabOptions = [
    { label: 'Abertos', value: 'OPEN' as StatusTab },
    { label: 'Em andamento', value: 'IN_PROGRESS' as StatusTab },
    { label: 'Concluídos', value: 'COMPLETED' as StatusTab },
    { label: 'Todos', value: 'ALL' as StatusTab },
  ];

  protected readonly priorityOptions: { label: string; value: TicketPriority }[] = [
    { label: 'Baixa', value: 'LOW' },
    { label: 'Média', value: 'MEDIUM' },
    { label: 'Alta', value: 'HIGH' },
    { label: 'Urgente', value: 'URGENT' },
  ];

  protected readonly propertyById = computed(() => new Map(this.properties().map((p) => [p.id, p])));
  protected readonly unitById = computed(() => new Map(this.units().map((u) => [u.id, u])));

  protected readonly filteredTickets = computed(() => {
    const tab = this.statusTab();
    const prio = this.priorityFilter();
    return this.tickets()
      .filter((t) => (tab === 'ALL' || t.status === tab) && (!prio || t.priority === prio))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  });

  protected readonly selectedTicket = computed(() => {
    const id = this.selectedTicketId();
    if (!id) {
      return null;
    }
    return this.tickets().find((t) => t.id === id) ?? null;
  });

  ngOnInit(): void {
    this.loadWorkspace();
  }

  protected loadWorkspace(preserveId?: string | null): void {
    this.loading.set(true);
    forkJoin({
      tickets: this.maintenanceService.listTickets({ limit: 100, offset: 0 }),
      properties: this.propertiesService
        .listProperties(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      units: this.propertiesService
        .listAllUnits(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ tickets, properties, units }) => {
          this.tickets.set(tickets.data);
          this.properties.set(properties.data);
          this.units.set(units.data);

          const preferred = preserveId ?? this.selectedTicketId();
          const list = this.filteredTickets();
          const found =
            (preferred && tickets.data.find((t) => t.id === preferred)) || list[0] || tickets.data[0] || null;
          if (found) {
            this.selectTicket(found);
          } else {
            this.selectedTicketId.set(null);
            this.ticketAttachments.set([]);
            this.ticketAttachmentsError.set(null);
            this.unitPhotos.set([]);
          }
        },
      });
  }

  protected selectTicket(ticket: TicketResponse): void {
    this.selectedTicketId.set(ticket.id);
    this.uploadError.set(null);
    this.loadTicketAttachments(ticket.id);
    if (ticket.unit_id) {
      this.loadUnitPhotos(ticket.unit_id);
    } else {
      this.unitPhotos.set([]);
    }
  }

  protected getLocationLabel(ticket: TicketResponse): string {
    const prop = this.propertyById().get(ticket.property_id)?.name ?? 'Empreendimento';
    const unit = ticket.unit_id ? this.unitById().get(ticket.unit_id)?.identifier : null;
    return unit ? `${prop} · ${unit}` : `${prop} · Área comum`;
  }

  protected openNewDialog(): void {
    this.editingTicket.set(null);
    this.formDialogVisible.set(true);
  }

  protected openEditDialog(ticket: TicketResponse): void {
    this.editingTicket.set(ticket);
    this.formDialogVisible.set(true);
  }

  protected onTicketSaved(saved: TicketResponse): void {
    if (saved.status === 'OPEN' || saved.status === 'IN_PROGRESS' || saved.status === 'COMPLETED') {
      this.statusTab.set(saved.status);
    }
    this.loadWorkspace(saved.id);
  }

  protected transitionStatus(ticket: TicketResponse, nextStatus: 'IN_PROGRESS' | 'OPEN' | 'CANCELED'): void {
    this.transitioning.set(true);
    this.maintenanceService
      .updateTicket(ticket.id, {
        property_id: ticket.property_id,
        unit_id: ticket.unit_id ?? null,
        title: ticket.title,
        description: ticket.description,
        priority: ticket.priority,
        status: nextStatus,
        cost_cents: ticket.cost_cents,
      })
      .pipe(finalize(() => this.transitioning.set(false)))
      .subscribe({
        next: (updated) => {
          this.tickets.update((list) => list.map((t) => (t.id === updated.id ? updated : t)));
          if (nextStatus === 'IN_PROGRESS' || nextStatus === 'OPEN') {
            this.statusTab.set(nextStatus);
          }
          const statusLabels: Record<TicketStatus, string> = {
            OPEN: 'Aberto',
            IN_PROGRESS: 'Em andamento',
            COMPLETED: 'Concluído',
            CANCELED: 'Cancelado',
          };
          this.messageService.add({
            severity: 'success',
            summary: 'Status atualizado',
            detail: `Chamado movido para ${statusLabels[nextStatus]}.`,
          });
        },
      });
  }

  protected openCompleteDialog(): void {
    this.completeDialogVisible.set(true);
  }

  protected onTicketCompleted(updated: TicketResponse): void {
    this.tickets.update((list) => list.map((t) => (t.id === updated.id ? updated : t)));
    this.statusTab.set('COMPLETED');
    this.selectedTicketId.set(updated.id);
  }

  protected confirmDeleteTicket(ticket: TicketResponse): void {
    this.confirmationService.confirm({
      header: 'Excluir chamado',
      message: `Deseja excluir o chamado "${ticket.title}"?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.maintenanceService.deleteTicket(ticket.id).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Chamado excluído',
              detail: `${ticket.title} removido.`,
            });
            this.loadWorkspace(null);
          },
        });
      },
    });
  }

  protected onPhotoSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0] ?? null;
    if (inputEl) {
      inputEl.value = '';
    }
    const unitId = this.selectedTicket()?.unit_id;
    if (!unitId || !file) {
      return;
    }

    const validationError = validateAttachmentFile(file);
    if (validationError) {
      this.uploadError.set(validationError);
      return;
    }

    this.uploadError.set(null);
    this.uploadingPhoto.set(true);
    this.uploadProgress.set(10);

    this.propertiesService
      .uploadUnitAttachment(unitId, file, 'OTHER')
      .pipe(finalize(() => this.uploadingPhoto.set(false)))
      .subscribe({
        next: (evt) => {
          if (evt.type === 'progress') {
            this.uploadProgress.set(evt.percent);
          } else {
            this.uploadProgress.set(100);
            this.unitPhotos.update((list) => [evt.attachment, ...list]);
            this.messageService.add({
              severity: 'success',
              summary: 'Foto anexada',
              detail: `${evt.attachment.file_name} enviada para a unidade.`,
            });
          }
        },
        error: (err: unknown) => {
          this.uploadError.set(parseProblemDetail(err).detail);
        },
      });
  }

  protected openAttachment(att: AttachmentResponse): void {
    this.openingAttachmentId.set(att.id);
    this.propertiesService
      .openAttachment(att)
      .pipe(finalize(() => this.openingAttachmentId.set(null)))
      .subscribe();
  }

  protected openTicketAttachment(att: TicketAttachmentResponse): void {
    this.openingAttachmentId.set(att.id);
    this.maintenanceService
      .openAttachment(att.id)
      .pipe(finalize(() => this.openingAttachmentId.set(null)))
      .subscribe({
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

  protected isEditable(status: TicketStatus): boolean {
    return status === 'OPEN' || status === 'IN_PROGRESS';
  }

  private loadTicketAttachments(ticketId: string): void {
    this.loadingTicketAttachments.set(true);
    this.ticketAttachmentsError.set(null);
    this.maintenanceService
      .listTicketAttachments(ticketId)
      .pipe(
        finalize(() => {
          if (this.selectedTicketId() === ticketId) {
            this.loadingTicketAttachments.set(false);
          }
        })
      )
      .subscribe({
        next: (res) => {
          if (this.selectedTicketId() === ticketId) {
            this.ticketAttachments.set(res.data);
          }
        },
        error: (err: unknown) => {
          if (this.selectedTicketId() === ticketId) {
            this.ticketAttachments.set([]);
            this.ticketAttachmentsError.set(parseProblemDetail(err).detail);
          }
        },
      });
  }

  private loadUnitPhotos(unitId: string): void {
    this.loadingPhotos.set(true);
    this.propertiesService
      .listUnitAttachments(unitId)
      .pipe(
        catchError(() => of({ data: [] })),
        finalize(() => this.loadingPhotos.set(false))
      )
      .subscribe((res) => this.unitPhotos.set(res.data));
  }
}
