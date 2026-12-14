import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import {
  AddInvoiceItemRequest,
  CreateDebtAgreementRequest,
  CreateInvoiceChargeRequest,
  CreateInvoiceRequest,
  DebtAgreementResponse,
  InvoiceChargeKind,
  InvoiceChargeResponse,
  InvoiceItemType,
  InvoiceResponse,
  InvoiceStatus,
  ListDebtAgreementsResponse,
  ListInvoicesResponse,
  PayInvoiceRequest,
  PaymentBillingType,
  PaymentMethod,
} from '../../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../../core/api/http-context.tokens';

export interface InvoiceListFilters {
  status?: InvoiceStatus | null;
  referenceMonth?: string | null;
  chargeKind?: InvoiceChargeKind | null;
  dueWithinDays?: number | null;
  limit?: number;
  offset?: number;
}

export interface InvoiceChargeIssueResult {
  charge: InvoiceChargeResponse;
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
  CASH: 'Dinheiro',
  TRANSFER: 'Transferência',
  BOLETO: 'Boleto',
};

const BILLING_TYPE_LABELS: Readonly<Record<PaymentBillingType, string>> = {
  PIX: 'Pix',
  BOLETO: 'Boleto Bancário',
  UNDEFINED: 'Pix ou Boleto',
};

export function invoiceItemTypeLabel(type: InvoiceItemType): string {
  return ITEM_TYPE_LABELS[type] ?? type;
}

export function paymentMethodLabel(method: PaymentMethod | null | undefined): string {
  if (!method) {
    return '—';
  }
  return PAYMENT_METHOD_LABELS[method] ?? method;
}

export function billingTypeLabel(type: PaymentBillingType): string {
  return BILLING_TYPE_LABELS[type] ?? type;
}

@Injectable({ providedIn: 'root' })
export class InvoicesService {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);

  listInvoices(filters: InvoiceListFilters = {}): Observable<ListInvoicesResponse> {
    const params: Record<string, string | number> = {
      limit: filters.limit ?? 100,
      offset: filters.offset ?? 0,
    };
    if (filters.status) {
      params['status'] = filters.status;
    }
    if (filters.referenceMonth) {
      params['reference_month'] = filters.referenceMonth;
    }
    if (filters.chargeKind) {
      params['charge_kind'] = filters.chargeKind;
    }
    if (filters.dueWithinDays && filters.dueWithinDays > 0) {
      params['due_within_days'] = filters.dueWithinDays;
    }
    return this.api.get<ListInvoicesResponse>('/invoices', { params });
  }

  createInvoice(payload: CreateInvoiceRequest): Observable<InvoiceResponse> {
    return this.api.post<InvoiceResponse>('/invoices', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listDebtAgreements(tenantId?: string): Observable<ListDebtAgreementsResponse> {
    const params: Record<string, string | number> = { limit: 100, offset: 0 };
    if (tenantId) {
      params['tenant_id'] = tenantId;
    }
    return this.api.get<ListDebtAgreementsResponse>('/invoices/agreements', { params });
  }

  createDebtAgreement(payload: CreateDebtAgreementRequest): Observable<DebtAgreementResponse> {
    return this.api.post<DebtAgreementResponse>('/invoices/agreements', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getInvoice(id: string): Observable<InvoiceResponse> {
    return this.api.get<InvoiceResponse>(`/invoices/${id}`);
  }

  addInvoiceItem(id: string, payload: AddInvoiceItemRequest): Observable<InvoiceResponse> {
    return this.api.post<InvoiceResponse>(`/invoices/${id}/items`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  payInvoice(
    id: string,
    payload: PayInvoiceRequest,
    idempotencyKey: string,
  ): Observable<InvoiceResponse> {
    return this.api.post<InvoiceResponse>(`/invoices/${id}/pay`, payload, {
      idempotencyKey,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  downloadReceiptPdf(id: string): Observable<Blob> {
    return this.api.getBlob(`/invoices/${id}/receipt-pdf`);
  }

  getInvoiceCharge(id: string): Observable<InvoiceChargeResponse> {
    return this.api.get<InvoiceChargeResponse>(`/invoices/${id}/charge`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  createInvoiceCharge(
    id: string,
    payload: CreateInvoiceChargeRequest,
  ): Observable<InvoiceChargeIssueResult> {
    return this.http
      .post<InvoiceChargeResponse>(`/api/v1/invoices/${id}/charge`, payload, {
        observe: 'response',
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        map((response) => ({
          charge: response.body as InvoiceChargeResponse,
          created: response.status === 201,
        })),
      );
  }

  cancelInvoiceCharge(id: string): Observable<void> {
    return this.api.delete<void>(`/invoices/${id}/charge`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  syncInvoiceCharge(id: string): Observable<InvoiceChargeResponse> {
    return this.api.post<InvoiceChargeResponse>(`/invoices/${id}/charge/sync`, null, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
