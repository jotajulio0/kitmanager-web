import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  ListNotificationDeliveriesResponse,
  NotificationConfigResponse,
  NotificationDeliveryStatus,
  NotificationEventType,
  NotificationRecipientType,
  SendTestNotificationResponse,
  UpsertNotificationConfigRequest,
} from '../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { KmPillTone } from '../../shared/components/status-pill/km-status-pill.component';

export type KnownNotificationEventType =
  NotificationEventType | 'SIGNATURE_REQUESTED' | 'SIGNATURE_COMPLETED';

export interface NotificationDeliveryFilters {
  status?: NotificationDeliveryStatus | null;
  eventType?: KnownNotificationEventType | null;
  recipientType?: NotificationRecipientType | null;
  limit?: number;
  offset?: number;
}

export interface DeliveryStatusDescriptor {
  label: string;
  tone: KmPillTone;
}

export const NOTIFICATION_EVENT_LABELS: Readonly<Record<KnownNotificationEventType, string>> = {
  INVOICE_ISSUED: 'Fatura emitida',
  CHARGE_ISSUED: 'Cobrança enviada (Pix/Boleto)',
  INVOICE_DUE_REMINDER: 'Lembrete de vencimento',
  INVOICE_PAYMENT_CONFIRMED: 'Pagamento confirmado',
  INVOICE_OVERDUE_TENANT: 'Atraso (Inquilino)',
  INVOICE_OVERDUE_OWNER: 'Atraso (Proprietário)',
  LEASE_READJUSTMENT_ALERT: 'Alerta de reajuste',
  LEASE_READJUSTED: 'Reajuste de aluguel',
  LEASE_EXPIRING_ALERT: 'Contrato vencendo',
  TEST_NOTIFICATION: 'Mensagem de teste',
  SIGNATURE_REQUESTED: 'Convite de assinatura eletrônica',
  SIGNATURE_COMPLETED: 'Assinatura eletrônica concluída',
};

export const NOTIFICATION_RECIPIENT_LABELS: Readonly<Record<NotificationRecipientType, string>> = {
  TENANT: 'Inquilino',
  ADMIN: 'Administrador',
};

export const NOTIFICATION_STATUS_META: Readonly<
  Record<NotificationDeliveryStatus, DeliveryStatusDescriptor>
> = {
  PENDING: { label: 'Na fila', tone: 'warning' },
  PROCESSING: { label: 'Processando', tone: 'info' },
  SENT: { label: 'Enviada', tone: 'success' },
  FAILED: { label: 'Falhou', tone: 'danger' },
  CANCELED: { label: 'Cancelada', tone: 'neutral' },
};

export function notificationEventLabel(type: KnownNotificationEventType | string): string {
  return Object.prototype.hasOwnProperty.call(NOTIFICATION_EVENT_LABELS, type)
    ? NOTIFICATION_EVENT_LABELS[type as KnownNotificationEventType]
    : type;
}

export function notificationRecipientLabel(type: NotificationRecipientType): string {
  return NOTIFICATION_RECIPIENT_LABELS[type] ?? type;
}

export function notificationDeliveryStatusMeta(
  status: NotificationDeliveryStatus,
): DeliveryStatusDescriptor {
  return NOTIFICATION_STATUS_META[status] ?? { label: status, tone: 'neutral' };
}

export function chargeTemplateBadgeLabel(templateName: string | null | undefined): string | null {
  if (templateName === 'kitmanager_charge_issued_pix') {
    return 'Pix';
  }
  if (templateName === 'kitmanager_charge_issued_boleto') {
    return 'Boleto';
  }
  if (templateName === 'kitmanager_lease_readjusted') {
    return 'Reajuste';
  }
  if (
    templateName === 'kitmanager_signature_requested' ||
    templateName === 'kitmanager_signature_completed'
  ) {
    return 'Assinatura';
  }
  return null;
}

/**
 * Maps `POST /api/v1/settings/notifications/test` errors into clear, context-specific
 * pt-BR feedback (distinguishing monthly quota vs rate-limit 429, provider rejection 422,
 * provider unavailability 503, offline status 0, and generic 500).
 */
export function mapTestNotificationError(error: unknown): ParsedProblemDetail {
  const parsed = parseProblemDetail(error);
  const rawDetail =
    error instanceof HttpErrorResponse &&
    typeof error.error === 'object' &&
    error.error !== null &&
    typeof (error.error as { detail?: unknown }).detail === 'string'
      ? (error.error as { detail: string }).detail
      : '';

  if (parsed.status === 0) {
    return {
      ...parsed,
      title: 'Sem conexão com o servidor',
      detail: 'Não foi possível comunicar com a API. Verifique sua conexão e tente novamente.',
    };
  }

  if (parsed.status === 429) {
    const isQuota =
      /quota|cota|limite mensal/i.test(rawDetail) || /limite mensal/i.test(parsed.detail);
    return {
      ...parsed,
      title: isQuota ? 'Limite mensal atingido' : 'Muitas tentativas',
      detail: isQuota
        ? 'O limite mensal de envios de WhatsApp da organização foi atingido.'
        : 'Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.',
    };
  }

  if (parsed.status === 503) {
    return {
      ...parsed,
      title: 'WhatsApp temporariamente indisponível',
      detail:
        'O serviço de envio do WhatsApp está temporariamente indisponível. Tente novamente em alguns minutos.',
    };
  }

  if (parsed.status === 422) {
    const isDisabled = /(disabled|not enabled|desativad)/i.test(rawDetail);
    const isMissingPhone =
      /(phone|telefone|número).*(required|missing|empty|not configured|não cadastrado)/i.test(
        rawDetail,
      );
    if (isDisabled) {
      return {
        ...parsed,
        title: 'Envio desativado',
        detail:
          'Ative as notificações do WhatsApp e os alertas administrativos antes de enviar uma mensagem de teste.',
      };
    }
    if (isMissingPhone) {
      return {
        ...parsed,
        title: 'Telefone do administrador obrigatório',
        detail:
          'Informe o número de WhatsApp do administrador para ativar alertas administrativos.',
      };
    }
    return {
      ...parsed,
      title: 'Mensagem de teste recusada',
      detail:
        parsed.fieldErrors[0]?.message ??
        'O provedor do WhatsApp recusou a mensagem de teste. Verifique se o número cadastrado possui conta ativa no WhatsApp.',
    };
  }

  if (parsed.status >= 500) {
    return {
      ...parsed,
      title: 'Erro ao enviar teste',
      detail:
        'Ocorreu uma falha inesperada ao enviar a mensagem de teste. Tente novamente em instantes.',
    };
  }

  return parsed;
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly api = inject(ApiClientService);

  getSettings(): Observable<NotificationConfigResponse> {
    return this.api.get<NotificationConfigResponse>('/settings/notifications', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateSettings(payload: UpsertNotificationConfigRequest): Observable<NotificationConfigResponse> {
    return this.api.put<NotificationConfigResponse>('/settings/notifications', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  sendTest(): Observable<SendTestNotificationResponse> {
    return this.api.post<SendTestNotificationResponse>('/settings/notifications/test', null, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listDeliveries(
    filters: NotificationDeliveryFilters = {},
  ): Observable<ListNotificationDeliveriesResponse> {
    const params: Record<string, string | number> = {
      limit: filters.limit ?? 20,
      offset: filters.offset ?? 0,
    };

    if (filters.status) {
      params['status'] = filters.status;
    }
    if (filters.eventType) {
      params['event_type'] = filters.eventType;
    }
    if (filters.recipientType) {
      params['recipient_type'] = filters.recipientType;
    }

    return this.api.get<ListNotificationDeliveriesResponse>('/notifications', {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
