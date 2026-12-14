import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  CreateLeaseRequest,
  CreateLeaseResponse,
  GuaranteeType,
  LeaseReadjustmentIndexCode,
  LeaseReadjustmentResponse,
  LeaseResponse,
  LeaseStatus,
  ListLeaseReadjustmentsResponse,
  ListLeasesResponse,
  ReadjustLeaseRequest,
  ReadjustmentIndex,
  ReadjustmentPreviewResponse,
  TerminateLeaseRequest,
  TerminateLeaseResponse,
} from '../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';

export interface ProRataPreview {
  days: number;
  proRataRentCents: number;
  proRataCondoCents: number;
  totalCents: number;
}

const GUARANTEE_LABELS: Readonly<Record<GuaranteeType, string>> = {
  DEPOSIT: 'Caução',
  GUARANTOR: 'Fiador',
  INSURANCE: 'Seguro Fiança',
  NONE: 'Sem garantia',
};

const READJUSTMENT_INDEX_LABELS: Readonly<Record<string, string>> = {
  IPCA: 'IPCA',
  IGPM: 'IGP-M',
  INPC: 'INPC',
  FIXED: 'Fixo',
  MANUAL: 'Manual',
};

export function guaranteeTypeLabel(type: GuaranteeType): string {
  return GUARANTEE_LABELS[type] ?? type;
}

export function readjustmentIndexLabel(
  index: LeaseReadjustmentIndexCode | ReadjustmentIndex | string,
): string {
  return READJUSTMENT_INDEX_LABELS[index] ?? index;
}

/**
 * Computes commercial 30-day month pro-rata preview strictly in integer cents.
 */
export function calculateProRataPreview(
  rentCents: number,
  condoCents: number,
  terminationDate: Date | null | undefined,
): ProRataPreview {
  if (!terminationDate || Number.isNaN(terminationDate.getTime())) {
    return { days: 0, proRataRentCents: 0, proRataCondoCents: 0, totalCents: 0 };
  }

  const dayOfMonth = terminationDate.getDate();
  const days = Math.min(30, Math.max(1, dayOfMonth));

  const safeRent = Math.max(0, Math.trunc(rentCents));
  const safeCondo = Math.max(0, Math.trunc(condoCents));

  const proRataRentCents = Math.trunc((safeRent * days + 15) / 30);
  const proRataCondoCents = Math.trunc((safeCondo * days + 15) / 30);

  return {
    days,
    proRataRentCents,
    proRataCondoCents,
    totalCents: proRataRentCents + proRataCondoCents,
  };
}

@Injectable({ providedIn: 'root' })
export class LeasesService {
  private readonly api = inject(ApiClientService);

  listLeases(status?: LeaseStatus | null, limit = 100, offset = 0): Observable<ListLeasesResponse> {
    const params: Record<string, string | number> = { limit, offset };
    if (status) {
      params['status'] = status;
    }
    return this.api.get<ListLeasesResponse>('/leases', { params });
  }

  getLease(id: string): Observable<LeaseResponse> {
    return this.api.get<LeaseResponse>(`/leases/${id}`);
  }

  createLease(payload: CreateLeaseRequest): Observable<CreateLeaseResponse> {
    return this.api.post<CreateLeaseResponse>('/leases', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  terminateLease(id: string, payload: TerminateLeaseRequest): Observable<TerminateLeaseResponse> {
    return this.api.post<TerminateLeaseResponse>(`/leases/${id}/terminate`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  downloadContractPdf(id: string): Observable<Blob> {
    return this.api.getBlob(`/leases/${id}/contract-pdf`);
  }

  previewReadjustment(
    leaseId: string,
    options?: { effectiveMonth?: string; allowNegative?: boolean },
  ): Observable<ReadjustmentPreviewResponse> {
    const params: Record<string, string | boolean> = {};
    if (options?.effectiveMonth) {
      params['effective_month'] = options.effectiveMonth;
    }
    if (options?.allowNegative !== undefined) {
      params['allow_negative'] = options.allowNegative;
    }
    return this.api.get<ReadjustmentPreviewResponse>(`/leases/${leaseId}/readjustment-preview`, {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  applyReadjustment(
    leaseId: string,
    payload: ReadjustLeaseRequest,
  ): Observable<LeaseReadjustmentResponse> {
    return this.api.post<LeaseReadjustmentResponse>(`/leases/${leaseId}/readjust`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listReadjustments(leaseId: string): Observable<ListLeaseReadjustmentsResponse> {
    return this.api.get<ListLeaseReadjustmentsResponse>(`/leases/${leaseId}/readjustments`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  downloadAmendmentPdf(leaseId: string, readjustmentId: string): Observable<Blob> {
    return this.api.getBlob(`/leases/${leaseId}/readjustments/${readjustmentId}/amendment-pdf`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
