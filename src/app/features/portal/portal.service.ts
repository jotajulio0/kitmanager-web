import { HttpClient, HttpContext, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, filter, map, tap } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  CreatePortalChargeRequest,
  CreatePortalTicketRequest,
  GuaranteeType,
  InvoiceItemType,
  InvoiceStatus,
  ListPortalAttachmentsResponse,
  ListPortalInvoicesResponse,
  ListPortalLeasesResponse,
  ListPortalTicketsResponse,
  PaymentBillingType,
  PaymentMethod,
  PortalAttachmentResponse,
  PortalChargeDetail,
  PortalInvoiceResponse,
  PortalLeaseResponse,
  PortalPreferencesResponse,
  PortalPresignedURLResponse,
  PortalProfileResponse,
  PortalSummaryResponse,
  PortalTicketResponse,
  ReadjustmentIndex,
  TicketStatus,
  UpdatePortalPreferencesRequest,
} from '../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';

export interface PortalInvoiceFilters {
  status?: InvoiceStatus;
  referenceMonth?: string;
  limit?: number;
  offset?: number;
}

export interface PortalTicketFilters {
  status?: TicketStatus;
  limit?: number;
  offset?: number;
}

export type PortalAttachmentUploadEvent =
  | { type: 'progress'; percent: number }
  | { type: 'complete'; attachment: PortalAttachmentResponse };

export interface PortalSecondCopyResult {
  charge: PortalChargeDetail;
  created: boolean;
}

const ITEM_TYPE_LABELS: Readonly<Record<InvoiceItemType, string>> = {
  RENT: 'Aluguel',
  CONDO: 'Condomínio',
  IPTU: 'IPTU',
  WATER: 'Água',
  ELECTRICITY: 'Energia',
  DISCOUNT: 'Desconto',
  EXTRA: 'Extra',
};

const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  PIX: 'Pix',
  BOLETO: 'Boleto',
  TRANSFER: 'Transferência Bancária',
  CASH: 'Dinheiro',
};

const BILLING_TYPE_LABELS: Readonly<Record<PaymentBillingType, string>> = {
  PIX: 'Pix',
  BOLETO: 'Boleto Bancário',
  UNDEFINED: 'Pix ou Boleto',
};

const GUARANTEE_TYPE_LABELS: Readonly<Record<GuaranteeType, string>> = {
  DEPOSIT: 'Caução',
  GUARANTOR: 'Fiador',
  INSURANCE: 'Seguro Fiança',
  NONE: 'Sem garantia',
};

const READJUSTMENT_INDEX_LABELS: Readonly<Record<ReadjustmentIndex, string>> = {
  IPCA: 'IPCA',
  IGPM: 'IGP-M',
  INPC: 'INPC',
  FIXED: 'Valor fixo',
};

export function portalInvoiceItemLabel(type: InvoiceItemType): string {
  return ITEM_TYPE_LABELS[type] ?? type;
}

export function portalPaymentMethodLabel(method?: PaymentMethod | null): string {
  if (!method) {
    return 'Não informado';
  }
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

export function portalBillingTypeLabel(type?: PaymentBillingType | null): string {
  if (!type) {
    return 'Pix ou Boleto';
  }
  return BILLING_TYPE_LABELS[type] ?? type;
}

export function portalGuaranteeTypeLabel(type: GuaranteeType): string {
  return GUARANTEE_TYPE_LABELS[type] ?? type;
}

export function portalReadjustmentIndexLabel(index: ReadjustmentIndex): string {
  return READJUSTMENT_INDEX_LABELS[index] ?? index;
}

export function formatPortalPropertyAddress(lease: PortalLeaseResponse): string {
  const streetPart = `${lease.property_street}, ${lease.property_number}${
    lease.property_complement ? ` (${lease.property_complement})` : ''
  }`;
  return `${streetPart} — ${lease.property_neighborhood}, ${lease.property_city}/${lease.property_state}`;
}

@Injectable({ providedIn: 'root' })
export class PortalService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);

  getMe(): Observable<PortalProfileResponse> {
    return this.api.get<PortalProfileResponse>('/portal/me');
  }

  updatePreferences(
    payload: UpdatePortalPreferencesRequest
  ): Observable<PortalPreferencesResponse> {
    const strictPayload: UpdatePortalPreferencesRequest = {
      whatsapp_notifications_enabled: Boolean(payload.whatsapp_notifications_enabled),
    };
    return this.api.patch<PortalPreferencesResponse>('/portal/preferences', strictPayload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getSummary(): Observable<PortalSummaryResponse> {
    return this.api.get<PortalSummaryResponse>('/portal/summary');
  }

  listLeases(): Observable<ListPortalLeasesResponse> {
    return this.api.get<ListPortalLeasesResponse>('/portal/leases');
  }

  downloadContractPdf(leaseId: string): Observable<Blob> {
    return this.api.getBlob(`/portal/leases/${leaseId}/contract-pdf`);
  }

  listInvoices(filters: PortalInvoiceFilters = {}): Observable<ListPortalInvoicesResponse> {
    const params: Record<string, string | number> = {
      limit: filters.limit ?? 50,
      offset: filters.offset ?? 0,
    };
    if (filters.status) {
      params['status'] = filters.status;
    }
    if (filters.referenceMonth) {
      params['reference_month'] = filters.referenceMonth;
    }
    return this.api.get<ListPortalInvoicesResponse>('/portal/invoices', { params });
  }

  getInvoice(invoiceId: string): Observable<PortalInvoiceResponse> {
    return this.api.get<PortalInvoiceResponse>(`/portal/invoices/${invoiceId}`);
  }

  issueSecondCopyCharge(
    invoiceId: string,
    billingType?: PaymentBillingType
  ): Observable<PortalSecondCopyResult> {
    const body: CreatePortalChargeRequest = billingType ? { billing_type: billingType } : {};
    return this.http
      .post<PortalChargeDetail>(`/api/v1/portal/invoices/${invoiceId}/charge`, body, {
        observe: 'response',
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        map((response) => ({
          charge: response.body as PortalChargeDetail,
          created: response.status === 201,
        }))
      );
  }

  downloadReceiptPdf(invoiceId: string): Observable<Blob> {
    return this.api.getBlob(`/portal/invoices/${invoiceId}/receipt-pdf`);
  }

  listTickets(filters: PortalTicketFilters = {}): Observable<ListPortalTicketsResponse> {
    const params: Record<string, string | number> = {
      limit: filters.limit ?? 50,
      offset: filters.offset ?? 0,
    };
    if (filters.status) {
      params['status'] = filters.status;
    }
    return this.api.get<ListPortalTicketsResponse>('/portal/tickets', { params });
  }

  createTicket(payload: CreatePortalTicketRequest): Observable<PortalTicketResponse> {
    return this.api.post<PortalTicketResponse>('/portal/tickets', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listTicketAttachments(ticketId: string): Observable<ListPortalAttachmentsResponse> {
    return this.api.get<ListPortalAttachmentsResponse>(`/portal/tickets/${ticketId}/attachments`);
  }

  uploadTicketAttachment(ticketId: string, file: File): Observable<PortalAttachmentUploadEvent> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    return this.http
      .post<PortalAttachmentResponse>(`/api/v1/portal/tickets/${ticketId}/attachments`, formData, {
        reportProgress: true,
        observe: 'events',
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        filter(
          (event) =>
            event.type === HttpEventType.UploadProgress || event.type === HttpEventType.Response
        ),
        map((event): PortalAttachmentUploadEvent => {
          if (event.type === HttpEventType.UploadProgress) {
            const percent =
              event.total && event.total > 0
                ? Math.min(100, Math.round((event.loaded / event.total) * 100))
                : 50;
            return { type: 'progress', percent };
          }

          return {
            type: 'complete',
            attachment: event.body as PortalAttachmentResponse,
          };
        })
      );
  }

  getAttachmentPresignedUrl(attachmentId: string): Observable<PortalPresignedURLResponse> {
    return this.api.get<PortalPresignedURLResponse>(
      `/portal/attachments/${attachmentId}/presigned-url`
    );
  }

  openAttachment(attachmentId: string): Observable<PortalPresignedURLResponse> {
    return this.getAttachmentPresignedUrl(attachmentId).pipe(
      tap((res) => {
        if (typeof window !== 'undefined' && res.url) {
          window.open(res.url, '_blank', 'noopener,noreferrer');
        }
      })
    );
  }
}
