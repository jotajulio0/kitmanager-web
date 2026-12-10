import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  ChargeStatus,
  InvoiceStatus,
  LeaseStatus,
  TicketPriority,
  TicketStatus,
  UnitStatus,
  UserRole,
} from '../../../core/api/api-types';

export type KmPillTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

export type KmKnownStatus =
  | UnitStatus
  | InvoiceStatus
  | LeaseStatus
  | TicketPriority
  | TicketStatus
  | ChargeStatus
  | UserRole
  | string;

interface StatusDescriptor {
  label: string;
  tone: KmPillTone;
}

const STATUS_MAP: Readonly<Record<string, StatusDescriptor>> = {
  // UnitStatus
  AVAILABLE: { label: 'Disponível', tone: 'success' },
  OCCUPIED: { label: 'Ocupada', tone: 'info' },
  NOTICE_PERIOD: { label: 'Aviso prévio', tone: 'warning' },
  MAINTENANCE: { label: 'Manutenção', tone: 'warning' },
  RESERVED: { label: 'Reservada', tone: 'neutral' },

  // InvoiceStatus & ChargeStatus
  PENDING: { label: 'Pendente', tone: 'warning' },
  PAID: { label: 'Paga', tone: 'success' },
  RECEIVED: { label: 'Recebida', tone: 'success' },
  CONFIRMED: { label: 'Confirmada', tone: 'success' },
  OVERDUE: { label: 'Em atraso', tone: 'danger' },
  RENEGOTIATED: { label: 'Renegociada', tone: 'info' },
  REFUNDED: { label: 'Estornada', tone: 'neutral' },
  CANCELED: { label: 'Cancelada', tone: 'neutral' },

  // Subscription Status
  TRIALING: { label: 'Teste 14 dias', tone: 'info' },
  PAST_DUE: { label: 'Pagamento pendente', tone: 'danger' },

  // LeaseStatus
  ACTIVE: { label: 'Ativo', tone: 'success' },
  ENDED: { label: 'Encerrado', tone: 'neutral' },

  // TicketPriority
  LOW: { label: 'Baixa', tone: 'neutral' },
  MEDIUM: { label: 'Média', tone: 'info' },
  HIGH: { label: 'Alta', tone: 'warning' },
  URGENT: { label: 'Urgente', tone: 'danger' },

  // TicketStatus
  OPEN: { label: 'Aberto', tone: 'info' },
  IN_PROGRESS: { label: 'Em andamento', tone: 'warning' },
  COMPLETED: { label: 'Concluído', tone: 'success' },

  // UserRole
  ADMIN: { label: 'Administrador', tone: 'neutral' },
  MANAGER: { label: 'Gerente', tone: 'info' },
  VIEWER: { label: 'Visualizador', tone: 'neutral' },
};

@Component({
  selector: 'km-status-pill',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="km-pill" [class]="toneClass()">
      @if (icon()) {
        <i [class]="icon()" aria-hidden="true"></i>
      }
      {{ resolvedLabel() }}
    </span>
  `,
})
export class KmStatusPillComponent {
  readonly status = input<KmKnownStatus | null | undefined>(null);
  readonly label = input<string | null | undefined>(null);
  readonly tone = input<KmPillTone | null | undefined>(null);
  readonly icon = input<string | null | undefined>(null);

  protected readonly descriptor = computed<StatusDescriptor>(() => {
    const key = (this.status() ?? '').toUpperCase();
    return STATUS_MAP[key] ?? { label: this.status() ?? '—', tone: 'neutral' };
  });

  protected readonly resolvedLabel = computed(() => this.label() ?? this.descriptor().label);

  protected readonly toneClass = computed(
    () => `km-pill--${this.tone() ?? this.descriptor().tone}`
  );
}
