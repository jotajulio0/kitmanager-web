import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import {
  PortalAttachmentResponse,
  PortalLeaseResponse,
  PortalTicketResponse,
  TicketPriority,
  TicketStatus,
} from '../../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../../core/api/problem-detail.util';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  formatFileSize,
  validateAttachmentFile,
} from '../../../core/utils/attachment.util';
import { KmEmptyStateComponent } from '../../../shared/components/empty-state/km-empty-state.component';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';
import { PortalService } from '../portal.service';

export const MAX_PORTAL_TICKET_ATTACHMENTS = 10;

interface PriorityOption {
  label: string;
  value: TicketPriority;
}

interface LeaseOption {
  label: string;
  value: string;
}

interface TimelineStep {
  key: TicketStatus;
  label: string;
  done: boolean;
  current: boolean;
}

@Component({
  selector: 'km-portal-maintenance',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    ProgressBarModule,
    SelectModule,
    SkeletonModule,
    TextareaModule,
    KmEmptyStateComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './portal-maintenance.component.html',
  styleUrl: './portal-maintenance.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalMaintenanceComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly portalService = inject(PortalService);
  private readonly route = inject(ActivatedRoute);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly tickets = signal<readonly PortalTicketResponse[]>([]);
  protected readonly activeLeases = signal<readonly PortalLeaseResponse[]>([]);
  protected readonly selectedTicketId = signal<string | null>(null);

  // Selected Ticket Attachments
  protected readonly loadingAttachments = signal(false);
  protected readonly attachments = signal<readonly PortalAttachmentResponse[]>([]);
  protected readonly uploadingAttachment = signal(false);
  protected readonly uploadProgress = signal(0);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly openingAttachmentId = signal<string | null>(null);

  // New Ticket Dialog
  protected readonly createDialogVisible = signal(false);
  protected readonly submitting = signal(false);
  protected readonly createError = signal<ParsedProblemDetail | null>(null);
  protected readonly pendingFile = signal<File | null>(null);
  protected readonly pendingFileError = signal<string | null>(null);

  protected readonly allowedAccept = ALLOWED_ATTACHMENT_ACCEPT;
  protected readonly maxAttachments = MAX_PORTAL_TICKET_ATTACHMENTS;
  protected readonly formatFileSize = formatFileSize;

  protected readonly priorityOptions: PriorityOption[] = [
    { label: 'Baixa', value: 'LOW' },
    { label: 'Média', value: 'MEDIUM' },
    { label: 'Alta', value: 'HIGH' },
    { label: 'Urgente', value: 'URGENT' },
  ];

  protected readonly createForm = this.fb.nonNullable.group({
    leaseId: ['', [Validators.required]],
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    description: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(2000)]],
    priority: ['MEDIUM' as TicketPriority, [Validators.required]],
  });

  protected readonly hasActiveLease = computed(() => this.activeLeases().length > 0);

  protected readonly leaseOptions = computed<LeaseOption[]>(() =>
    this.activeLeases().map((l) => ({
      label: `${l.unit_identifier} — ${l.property_name}`,
      value: l.id,
    }))
  );

  protected readonly selectedTicket = computed(() => {
    const id = this.selectedTicketId();
    if (!id) {
      return null;
    }
    return this.tickets().find((t) => t.id === id) ?? null;
  });

  protected readonly isSelectedTicketClosed = computed(() => {
    const status = this.selectedTicket()?.status;
    return status === 'COMPLETED' || status === 'CANCELED';
  });

  protected readonly attachmentCount = computed(() => this.attachments().length);

  protected readonly isAttachmentLimitReached = computed(
    () => this.attachmentCount() >= MAX_PORTAL_TICKET_ATTACHMENTS
  );

  protected readonly canUploadAttachment = computed(
    () =>
      !this.isSelectedTicketClosed() &&
      !this.isAttachmentLimitReached() &&
      !this.uploadingAttachment()
  );

  protected readonly timelineSteps = computed<TimelineStep[]>(() => {
    const ticket = this.selectedTicket();
    if (!ticket) {
      return [];
    }

    if (ticket.status === 'CANCELED') {
      return [
        { key: 'OPEN', label: 'Aberto', done: true, current: false },
        { key: 'CANCELED', label: 'Cancelado', done: true, current: true },
      ];
    }

    const order: TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'COMPLETED'];
    const labels: Record<'OPEN' | 'IN_PROGRESS' | 'COMPLETED', string> = {
      OPEN: 'Aberto',
      IN_PROGRESS: 'Em andamento',
      COMPLETED: 'Concluído',
    };
    const currentIdx = Math.max(0, order.indexOf(ticket.status));

    return (['OPEN', 'IN_PROGRESS', 'COMPLETED'] as const).map((status, idx) => ({
      key: status,
      label: labels[status],
      done: idx <= currentIdx,
      current: idx === currentIdx,
    }));
  });

  ngOnInit(): void {
    this.loadWorkspace(this.route.snapshot.queryParamMap.get('new') === '1');
  }

  protected loadWorkspace(openCreateAfterLoad = false): void {
    this.loading.set(true);
    forkJoin({
      tickets: this.portalService
        .listTickets({ limit: 50, offset: 0 })
        .pipe(catchError(() => of({ data: [], limit: 50, offset: 0 }))),
      leases: this.portalService.listLeases().pipe(catchError(() => of({ data: [] }))),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ tickets, leases }) => {
          this.tickets.set(tickets.data);
          const actives = leases.data.filter((l) => l.status === 'ACTIVE');
          this.activeLeases.set(actives);

          const preferredId = this.selectedTicketId();
          const target =
            (preferredId && tickets.data.find((t) => t.id === preferredId)) ||
            tickets.data[0] ||
            null;
          if (target) {
            this.selectTicket(target);
          } else {
            this.selectedTicketId.set(null);
            this.attachments.set([]);
          }

          if (openCreateAfterLoad) {
            this.openCreateDialog();
          }
        },
      });
  }

  protected selectTicket(ticket: PortalTicketResponse): void {
    this.selectedTicketId.set(ticket.id);
    this.uploadError.set(null);
    this.loadAttachments(ticket.id);
  }

  protected openCreateDialog(): void {
    this.createError.set(null);
    this.pendingFile.set(null);
    this.pendingFileError.set(null);

    const firstActiveLeaseId = this.activeLeases()[0]?.id ?? '';
    this.createForm.reset({
      leaseId: firstActiveLeaseId,
      title: '',
      description: '',
      priority: 'MEDIUM',
    });
    this.createDialogVisible.set(true);
  }

  protected onPendingFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0] ?? null;
    if (inputEl) {
      inputEl.value = '';
    }

    if (!file) {
      return;
    }

    const validationError = validateAttachmentFile(file);
    if (validationError) {
      this.pendingFileError.set(validationError);
      this.pendingFile.set(null);
      return;
    }

    this.pendingFileError.set(null);
    this.pendingFile.set(file);
  }

  protected removePendingFile(): void {
    this.pendingFile.set(null);
    this.pendingFileError.set(null);
  }

  protected submitCreateTicket(): void {
    if (!this.hasActiveLease()) {
      return;
    }
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const { leaseId, title, description, priority } = this.createForm.getRawValue();
    const fileToUpload = this.pendingFile();

    this.submitting.set(true);
    this.createError.set(null);

    this.portalService
      .createTicket({
        lease_id: leaseId,
        title: title.trim(),
        description: description.trim(),
        priority,
      })
      .subscribe({
        next: (created) => {
          this.tickets.update((list) => [created, ...list]);
          this.selectedTicketId.set(created.id);
          this.attachments.set([]);

          if (fileToUpload) {
            this.portalService
              .uploadTicketAttachment(created.id, fileToUpload)
              .pipe(finalize(() => this.submitting.set(false)))
              .subscribe({
                next: (evt) => {
                  if (evt.type === 'complete') {
                    this.attachments.set([evt.attachment]);
                    this.finishTicketCreation(created, true);
                  }
                },
                error: () => {
                  this.finishTicketCreation(created, false);
                  this.messageService.add({
                    severity: 'warn',
                    summary: 'Chamado criado sem anexo',
                    detail:
                      'O chamado foi aberto, mas não foi possível enviar o anexo. Você pode tentar enviá-lo novamente nos detalhes.',
                    life: 6000,
                  });
                },
              });
            return;
          }

          this.submitting.set(false);
          this.finishTicketCreation(created, true);
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.createError.set(parseProblemDetail(err));
        },
      });
  }

  protected onDetailAttachmentSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0] ?? null;
    if (inputEl) {
      inputEl.value = '';
    }

    const ticket = this.selectedTicket();
    if (!ticket || !file) {
      return;
    }

    if (ticket.status === 'COMPLETED' || ticket.status === 'CANCELED') {
      this.uploadError.set('Este chamado está encerrado e não aceita novos anexos.');
      return;
    }

    if (this.attachments().length >= MAX_PORTAL_TICKET_ATTACHMENTS) {
      this.uploadError.set('Limite máximo de 10 anexos por chamado atingido.');
      return;
    }

    const validationError = validateAttachmentFile(file);
    if (validationError) {
      this.uploadError.set(validationError);
      return;
    }

    this.uploadError.set(null);
    this.uploadingAttachment.set(true);
    this.uploadProgress.set(10);

    this.portalService
      .uploadTicketAttachment(ticket.id, file)
      .pipe(finalize(() => this.uploadingAttachment.set(false)))
      .subscribe({
        next: (evt) => {
          if (evt.type === 'progress') {
            this.uploadProgress.set(evt.percent);
          } else {
            this.uploadProgress.set(100);
            this.attachments.update((list) => [evt.attachment, ...list]);
            this.messageService.add({
              severity: 'success',
              summary: 'Anexo enviado',
              detail: `${evt.attachment.file_name} foi anexado ao chamado.`,
            });
          }
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          this.uploadError.set(this.resolveAttachmentUploadError(problem));
          if (problem.status === 409) {
            this.loadAttachments(ticket.id);
          }
        },
      });
  }

  private resolveAttachmentUploadError(problem: ParsedProblemDetail): string {
    switch (problem.status) {
      case 413:
        return 'O arquivo excede o tamanho máximo permitido (5 MB).';
      case 429:
        return 'Limite de envios de anexos atingido (máximo de 20 por hora). Aguarde antes de tentar novamente.';
      case 422:
        return (
          problem.fieldErrors[0]?.message ??
          problem.detail ??
          'Tipo de arquivo não suportado. Envie JPG, PNG, WebP ou PDF.'
        );
      case 409:
        return problem.detail;
      default:
        return problem.detail;
    }
  }

  protected openAttachment(attachment: PortalAttachmentResponse): void {
    this.openingAttachmentId.set(attachment.id);
    this.portalService
      .openAttachment(attachment.id)
      .pipe(finalize(() => this.openingAttachmentId.set(null)))
      .subscribe();
  }

  protected isFieldInvalid(controlName: 'leaseId' | 'title' | 'description' | 'priority'): boolean {
    const control = this.createForm.controls[controlName];
    return control.invalid && (control.touched || control.dirty);
  }

  private finishTicketCreation(created: PortalTicketResponse, showSuccessToast: boolean): void {
    this.createDialogVisible.set(false);
    this.pendingFile.set(null);
    if (showSuccessToast) {
      this.messageService.add({
        severity: 'success',
        summary: 'Chamado aberto',
        detail: `"${created.title}" foi enviado para a administração.`,
      });
    }
  }

  private loadAttachments(ticketId: string): void {
    this.loadingAttachments.set(true);
    this.portalService
      .listTicketAttachments(ticketId)
      .pipe(finalize(() => this.loadingAttachments.set(false)))
      .subscribe({
        next: (res) => {
          this.attachments.set(res.data);
        },
        error: () => {
          this.attachments.set([]);
        },
      });
  }
}
