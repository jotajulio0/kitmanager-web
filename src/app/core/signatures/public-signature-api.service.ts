import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { SKIP_AUTH_INTERCEPTOR, SKIP_ERROR_TOAST } from '../api/http-context.tokens';
import {
  PublicSignatureEnvelopeResponse,
  PublicSignatureVerifyResponse,
  RequestSignatureOTPResponse,
  SignDocumentRequest,
} from './signature.models';
import { sanitizeSignDocumentRequest } from './signature-payload.util';

@Injectable({ providedIn: 'root' })
export class PublicSignatureApiService {
  private readonly api = inject(ApiClientService);

  private createPublicContext(): HttpContext {
    return new HttpContext().set(SKIP_AUTH_INTERCEPTOR, true).set(SKIP_ERROR_TOAST, true);
  }

  getPublicEnvelope(token: string): Observable<PublicSignatureEnvelopeResponse> {
    return this.api.get<PublicSignatureEnvelopeResponse>(
      `/public/signatures/${encodeURIComponent(token)}`,
      {
        withCredentials: false,
        context: this.createPublicContext(),
      },
    );
  }

  downloadPublicDocument(token: string): Observable<Blob> {
    return this.api.getBlob(`/public/signatures/${encodeURIComponent(token)}/document`, {
      withCredentials: false,
      context: this.createPublicContext(),
    });
  }

  requestPublicOtp(token: string): Observable<RequestSignatureOTPResponse> {
    return this.api.post<RequestSignatureOTPResponse>(
      `/public/signatures/${encodeURIComponent(token)}/otp`,
      null,
      {
        withCredentials: false,
        context: this.createPublicContext(),
      },
    );
  }

  signPublicDocument(
    token: string,
    req: SignDocumentRequest,
  ): Observable<PublicSignatureEnvelopeResponse> {
    return this.api.post<PublicSignatureEnvelopeResponse>(
      `/public/signatures/${encodeURIComponent(token)}/sign`,
      sanitizeSignDocumentRequest(req),
      {
        withCredentials: false,
        context: this.createPublicContext(),
      },
    );
  }

  verifyByHash(hash: string): Observable<PublicSignatureVerifyResponse> {
    return this.api.get<PublicSignatureVerifyResponse>(
      `/signatures/verify/${encodeURIComponent(hash)}`,
      {
        withCredentials: false,
        context: this.createPublicContext(),
      },
    );
  }
}
