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
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import {
  NotificationDeliveryResponse,
  NotificationDeliveryStatus,
  NotificationRecipientType,
} from '../../core/api/api-types';
import {
  ParsedProblemDetail,
  parseProblemDetail,
  translateDeliveryError,
} from '../../core/api/problem-detail.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';
import { KmPaywallGateComponent } from '../../shared/components/paywall-gate/km-paywall-gate.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import {
  KnownNotificationEventType,
  NotificationsService,
  chargeTemplateBadgeLabel,
  notificationDeliveryStatusMeta,
  notificationEventLabel,
  notificationRecipientLabel,
} from './notifications.service';

interface FilterOption<T> {
  label: string;
  value: T;
}

type KnownNotificationEntityType =
  NotificationDeliveryResponse['entity_type'] | 'SIGNATURE_ENVELOPE';

const ENTITY_TYPE_LABELS: Readonly<Record<KnownNotificationEntityType, string>> = {
  INVOICE: 'Fatura',
  LEASE: 'Contrato',
  ORGANIZATION: 'Organização',
  SIGNATURE_ENVELOPE: 'Envelope de Assinatura',
};

@Component({
  selector: 'km-notifications-history-page',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    DialogModule,
    SelectModule,
    SelectButtonModule,
    SkeletonModule,
    TableModule,
    HasRoleDirective,
    KmEmptyStateComponent,
    KmPageHeaderComponent,
    KmPaywallGateComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './notifications-history-page.component.html',
  styleUrl: './notifications-history-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsHistoryPageComponent implements OnInit {
  private readonly notificationsService = inject(NotificationsService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<ParsedProblemDetail | null>(null);
  protected readonly deliveries = signal<NotificationDeliveryResponse[]>([]);

  // Filters & offset pagination
  protected readonly statusFilter = signal<NotificationDeliveryStatus | null>(null);
  protected readonly eventTypeFilter = signal<KnownNotificationEventType | null>(null);
  protected readonly recipientTypeFilter = signal<NotificationRecipientType | null>(null);
  protected readonly pageSize = signal<number>(20);
  protected readonly offset = signal<number>(0);

  // Detail modal
  protected readonly selectedDelivery = signal<NotificationDeliveryResponse | null>(null);
  protected readonly detailDialogVisible = signal(false);

  protected readonly notificationEventLabel = notificationEventLabel;
  protected readonly notificationRecipientLabel = notificationRecipientLabel;
  protected readonly notificationDeliveryStatusMeta = notificationDeliveryStatusMeta;
  protected readonly chargeTemplateBadgeLabel = chargeTemplateBadgeLabel;
  protected readonly translateDeliveryError = translateDeliveryError;

  protected readonly statusOptions: FilterOption<NotificationDeliveryStatus>[] = [
    { label: 'Na fila', value: 'PENDING' },
    { label: 'Processando', value: 'PROCESSING' },
    { label: 'Enviada', value: 'SENT' },
    { label: 'Falhou', value: 'FAILED' },
    { label: 'Cancelada', value: 'CANCELED' },
  ];

  protected readonly eventTypeOptions: FilterOption<KnownNotificationEventType>[] = [
    { label: 'Fatura emitida', value: 'INVOICE_ISSUED' },
    { label: 'Cobrança enviada (Pix/Boleto)', value: 'CHARGE_ISSUED' },
    { label: 'Lembrete de vencimento', value: 'INVOICE_DUE_REMINDER' },
    { label: 'Pagamento confirmado', value: 'INVOICE_PAYMENT_CONFIRMED' },
    { label: 'Atraso (Inquilino)', value: 'INVOICE_OVERDUE_TENANT' },
    { label: 'Atraso (Proprietário)', value: 'INVOICE_OVERDUE_OWNER' },
    { label: 'Alerta de reajuste', value: 'LEASE_READJUSTMENT_ALERT' },
    { label: 'Reajuste de aluguel', value: 'LEASE_READJUSTED' },
    { label: 'Contrato vencendo', value: 'LEASE_EXPIRING_ALERT' },
    { label: 'Convite de assinatura eletrônica', value: 'SIGNATURE_REQUESTED' },
    { label: 'Assinatura eletrônica concluída', value: 'SIGNATURE_COMPLETED' },
    { label: 'Mensagem de teste', value: 'TEST_NOTIFICATION' },
  ];

  protected readonly recipientOptions: FilterOption<NotificationRecipientType | null>[] = [
    { label: 'Todos', value: null },
    { label: 'Inquilino', value: 'TENANT' },
    { label: 'Administrador', value: 'ADMIN' },
  ];

  protected readonly pageSizeOptions: FilterOption<number>[] = [
    { label: '20 por página', value: 20 },
    { label: '50 por página', value: 50 },
    { label: '100 por página', value: 100 },
  ];

  protected readonly hasActiveFilters = computed(
    () =>
      this.statusFilter() !== null ||
      this.eventTypeFilter() !== null ||
      this.recipientTypeFilter() !== null,
  );

  protected readonly hasPrevPage = computed(() => this.offset() > 0);
  protected readonly hasNextPage = computed(() => this.deliveries().length >= this.pageSize());

  protected readonly rangeLabel = computed(() => {
    const count = this.deliveries().length;
    if (count === 0) {
      return '0 registros';
    }
    const start = this.offset() + 1;
    const end = this.offset() + count;
    return `Exibindo ${start}–${end}`;
  });

  ngOnInit(): void {
    this.loadDeliveries();
  }

  protected loadDeliveries(): void {
    this.loading.set(true);
    this.loadError.set(null);

    this.notificationsService
      .listDeliveries({
        status: this.statusFilter(),
        eventType: this.eventTypeFilter(),
        recipientType: this.recipientTypeFilter(),
        limit: this.pageSize(),
        offset: this.offset(),
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => {
          this.deliveries.set(res.data);
        },
        error: (err: unknown) => {
          this.deliveries.set([]);
          this.loadError.set(parseProblemDetail(err));
        },
      });
  }

  protected onStatusFilterChange(value: NotificationDeliveryStatus | null): void {
    this.statusFilter.set(value);
    this.offset.set(0);
    this.loadDeliveries();
  }

  protected onEventTypeFilterChange(value: KnownNotificationEventType | null): void {
    this.eventTypeFilter.set(value);
    this.offset.set(0);
    this.loadDeliveries();
  }

  protected onRecipientFilterChange(value: NotificationRecipientType | null): void {
    this.recipientTypeFilter.set(value);
    this.offset.set(0);
    this.loadDeliveries();
  }

  protected onPageSizeChange(limit: number): void {
    this.pageSize.set(limit);
    this.offset.set(0);
    this.loadDeliveries();
  }

  protected clearFilters(): void {
    this.statusFilter.set(null);
    this.eventTypeFilter.set(null);
    this.recipientTypeFilter.set(null);
    this.offset.set(0);
    this.loadDeliveries();
  }

  protected previousPage(): void {
    if (!this.hasPrevPage()) {
      return;
    }
    this.offset.set(Math.max(0, this.offset() - this.pageSize()));
    this.loadDeliveries();
  }

  protected nextPage(): void {
    if (!this.hasNextPage()) {
      return;
    }
    this.offset.set(this.offset() + this.pageSize());
    this.loadDeliveries();
  }

  protected openDetail(delivery: NotificationDeliveryResponse): void {
    this.selectedDelivery.set(delivery);
    this.detailDialogVisible.set(true);
  }

  protected isAnonymizedPreview(preview: string): boolean {
    return preview.includes('anonimizado sob LGPD');
  }

  protected entityTypeLabel(entityType: KnownNotificationEntityType | string): string {
    return Object.prototype.hasOwnProperty.call(ENTITY_TYPE_LABELS, entityType)
      ? ENTITY_TYPE_LABELS[entityType as KnownNotificationEntityType]
      : entityType;
  }
}
