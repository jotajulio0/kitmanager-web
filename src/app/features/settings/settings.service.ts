import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  CreateOrgUserRequest,
  ListUsersResponse,
  OrgUserResponse,
  PaymentGatewayConfigResponse,
  RotateWebhookSecretResponse,
  UpsertPaymentGatewayConfigRequest,
} from '../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly api = inject(ApiClientService);

  listUsers(limit = 100, offset = 0): Observable<ListUsersResponse> {
    return this.api.get<ListUsersResponse>('/organization/users', { params: { limit, offset } });
  }

  createUser(payload: CreateOrgUserRequest): Observable<OrgUserResponse> {
    return this.api.post<OrgUserResponse>('/organization/users', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deactivateUser(userId: string): Observable<OrgUserResponse> {
    return this.api.post<OrgUserResponse>(`/organization/users/${userId}/deactivate`, null);
  }

  getPaymentGatewayConfig(): Observable<PaymentGatewayConfigResponse> {
    return this.api.get<PaymentGatewayConfigResponse>('/settings/payment-gateway', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  upsertPaymentGatewayConfig(
    payload: UpsertPaymentGatewayConfigRequest
  ): Observable<PaymentGatewayConfigResponse> {
    return this.api.put<PaymentGatewayConfigResponse>('/settings/payment-gateway', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deactivatePaymentGatewayConfig(): Observable<void> {
    return this.api.delete<void>('/settings/payment-gateway');
  }

  rotateWebhookSecret(): Observable<RotateWebhookSecretResponse> {
    return this.api.post<RotateWebhookSecretResponse>(
      '/settings/payment-gateway/rotate-webhook-secret',
      null
    );
  }
}
