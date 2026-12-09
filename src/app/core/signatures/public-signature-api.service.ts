import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { SKIP_AUTH_INTERCEPTOR, SKIP_ERROR_TOAST } from '../api/http-context.tokens';
import {
  PublicEnvelopeResponse,
  PublicVerifyResponse,
  RequestOTPResponse,
  SignDocumentRequest,
} from './signature.models';
import { sanitizeSignDocumentRequest } from './signature-payload.util';

@Injectable({ providedIn: 'root' })
export class PublicSignatureApiService {
  private readonly api = inject(ApiClientService);

  private createPublicContext(): HttpContext {
    return new HttpContext().set(SKIP_AUTH_INTERCEPTOR, true).set(SKIP_ERROR_TOAST, true);
  }

  getPublicEnvelope(token: string): Observable<PublicEnvelopeResponse> {
    return this.api.get<PublicEnvelopeResponse>(`/public/signatures/${encodeURIComponent(token)}`, {
      withCredentials: false,
      context: this.createPublicContext(),
    });
  }

  downloadPublicDocument(token: string): Observable<Blob> {
    return this.api.getBlob(`/public/signatures/${encodeURIComponent(token)}/document`, {
      withCredentials: false,
      context: this.createPublicContext(),
    });
  }

  requestPublicOtp(token: string): Observable<RequestOTPResponse> {
    return this.api.post<RequestOTPResponse>(
      `/public/signatures/${encodeURIComponent(token)}/otp`,
      null,
      {
        withCredentials: false,
        context: this.createPublicContext(),
      },
    );
  }

  signPublicDocument(token: string, req: SignDocumentRequest): Observable<PublicEnvelopeResponse> {
    return this.api.post<PublicEnvelopeResponse>(
      `/public/signatures/${encodeURIComponent(token)}/sign`,
      sanitizeSignDocumentRequest(req),
      {
        withCredentials: false,
        context: this.createPublicContext(),
      },
    );
  }

  verifyByHash(hash: string): Observable<PublicVerifyResponse> {
    return this.api.get<PublicVerifyResponse>(`/signatures/verify/${encodeURIComponent(hash)}`, {
      withCredentials: false,
      context: this.createPublicContext(),
    });
  }
}
