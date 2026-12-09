import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { SKIP_ERROR_TOAST } from '../api/http-context.tokens';
import {
  ListPortalEnvelopesFilters,
  ListPortalEnvelopesResponse,
  PortalEnvelopeResponse,
  RequestOTPResponse,
  SignDocumentRequest,
  SignatureDocumentVersion,
} from './signature.models';
import { sanitizeSignDocumentRequest } from './signature-payload.util';

@Injectable({ providedIn: 'root' })
export class PortalSignatureApiService {
  private readonly api = inject(ApiClientService);

  listEnvelopes(filters?: ListPortalEnvelopesFilters): Observable<ListPortalEnvelopesResponse> {
    const params: Record<string, string | number> = {};
    if (filters?.status) {
      params['status'] = filters.status;
    }
    if (filters?.limit !== undefined) {
      params['limit'] = filters.limit;
    }
    if (filters?.offset !== undefined) {
      params['offset'] = filters.offset;
    }

    return this.api.get<ListPortalEnvelopesResponse>('/portal/signatures', {
      params: Object.keys(params).length > 0 ? params : undefined,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getEnvelope(id: string): Observable<PortalEnvelopeResponse> {
    return this.api.get<PortalEnvelopeResponse>(`/portal/signatures/${encodeURIComponent(id)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  downloadDocument(id: string, version?: SignatureDocumentVersion): Observable<Blob> {
    return this.api.getBlob(`/portal/signatures/${encodeURIComponent(id)}/document`, {
      params: version ? { version } : undefined,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  requestOtp(id: string): Observable<RequestOTPResponse> {
    return this.api.post<RequestOTPResponse>(
      `/portal/signatures/${encodeURIComponent(id)}/otp`,
      null,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  signDocument(id: string, req: SignDocumentRequest): Observable<PortalEnvelopeResponse> {
    return this.api.post<PortalEnvelopeResponse>(
      `/portal/signatures/${encodeURIComponent(id)}/sign`,
      sanitizeSignDocumentRequest(req),
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
