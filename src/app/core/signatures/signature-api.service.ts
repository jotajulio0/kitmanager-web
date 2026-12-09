import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { SKIP_ERROR_TOAST } from '../api/http-context.tokens';
import {
  CancelEnvelopeRequest,
  CreateEnvelopeRequest,
  EnvelopeResponse,
  ListEnvelopesFilters,
  ListEnvelopesResponse,
  RegenerateSignerLinkResponse,
  RequestOTPResponse,
  SignDocumentRequest,
  SignatureDocumentVersion,
} from './signature.models';
import {
  sanitizeCancelEnvelopeRequest,
  sanitizeCreateEnvelopeRequest,
  sanitizeSignDocumentRequest,
} from './signature-payload.util';

@Injectable({ providedIn: 'root' })
export class SignatureApiService {
  private readonly api = inject(ApiClientService);

  createEnvelope(req: CreateEnvelopeRequest): Observable<EnvelopeResponse> {
    return this.api.post<EnvelopeResponse>('/signatures', sanitizeCreateEnvelopeRequest(req), {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  listEnvelopes(filters?: ListEnvelopesFilters): Observable<ListEnvelopesResponse> {
    const params: Record<string, string | number> = {};
    if (filters?.lease_id) {
      params['lease_id'] = filters.lease_id;
    }
    if (filters?.document_type) {
      params['document_type'] = filters.document_type;
    }
    if (filters?.status) {
      params['status'] = filters.status;
    }
    if (filters?.limit !== undefined) {
      params['limit'] = filters.limit;
    }
    if (filters?.offset !== undefined) {
      params['offset'] = filters.offset;
    }

    return this.api.get<ListEnvelopesResponse>('/signatures', {
      params: Object.keys(params).length > 0 ? params : undefined,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getEnvelope(id: string): Observable<EnvelopeResponse> {
    return this.api.get<EnvelopeResponse>(`/signatures/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  downloadDocument(id: string, version?: SignatureDocumentVersion): Observable<Blob> {
    return this.api.getBlob(`/signatures/${encodeURIComponent(id)}/document`, {
      params: version ? { version } : undefined,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  requestStaffOtp(id: string): Observable<RequestOTPResponse> {
    return this.api.post<RequestOTPResponse>(`/signatures/${encodeURIComponent(id)}/otp`, null, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  signAsStaff(id: string, req: SignDocumentRequest): Observable<EnvelopeResponse> {
    return this.api.post<EnvelopeResponse>(
      `/signatures/${encodeURIComponent(id)}/sign`,
      sanitizeSignDocumentRequest(req),
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  regenerateSignerLink(
    envelopeId: string,
    signerId: string,
  ): Observable<RegenerateSignerLinkResponse> {
    return this.api.post<RegenerateSignerLinkResponse>(
      `/signatures/${encodeURIComponent(envelopeId)}/signers/${encodeURIComponent(signerId)}/regenerate-link`,
      null,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  retrySealing(id: string): Observable<EnvelopeResponse> {
    return this.api.post<EnvelopeResponse>(
      `/signatures/${encodeURIComponent(id)}/retry-seal`,
      null,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  cancelEnvelope(id: string, req?: CancelEnvelopeRequest): Observable<EnvelopeResponse> {
    return this.api.post<EnvelopeResponse>(
      `/signatures/${encodeURIComponent(id)}/cancel`,
      sanitizeCancelEnvelopeRequest(req),
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
