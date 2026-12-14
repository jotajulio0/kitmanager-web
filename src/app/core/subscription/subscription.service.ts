import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { CheckoutSubscriptionRequest, SubscriptionStatusResponse } from '../api/api-types';
import { SKIP_ERROR_TOAST } from '../api/http-context.tokens';

@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private readonly api = inject(ApiClientService);

  getStatus(silent = false): Observable<SubscriptionStatusResponse> {
    return this.api.get<SubscriptionStatusResponse>('/subscription', {
      context: silent ? new HttpContext().set(SKIP_ERROR_TOAST, true) : undefined,
    });
  }

  checkout(payload: CheckoutSubscriptionRequest): Observable<SubscriptionStatusResponse> {
    return this.api.post<SubscriptionStatusResponse>('/subscription/checkout', payload);
  }

  cancel(): Observable<SubscriptionStatusResponse> {
    return this.api.post<SubscriptionStatusResponse>('/subscription/cancel', {});
  }
}
