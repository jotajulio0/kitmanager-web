import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  CreateOrgUserRequest,
  ListUsersResponse,
  MercadoPagoAuthorizeResponse,
  MercadoPagoCallbackRequest,
  OrgUserResponse,
  OrganizationLogoURLResponse,
  OrganizationProfileResponse,
  PaymentGatewayConfigResponse,
  PaymentGatewayProvider,
  RotateWebhookSecretResponse,
  UpdateOrganizationProfileRequest,
  UpsertPaymentGatewayConfigRequest,
} from '../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';

export interface MercadoPagoInitialPreferences {
  default_billing_type: 'PIX' | 'BOLETO';
  auto_issue_on_invoice_generation: boolean;
}

interface StoredMercadoPagoPreferences extends MercadoPagoInitialPreferences {
  saved_at: number;
}

const MP_PREFS_STORAGE_KEY = 'km_mp_oauth_initial_prefs';
const MP_PREFS_TTL_MS = 15 * 60 * 1000;

const PROVIDER_LABELS: Readonly<Record<PaymentGatewayProvider, string>> = {
  MERCADO_PAGO: 'Mercado Pago',
  ASAAS: 'Asaas',
};

export function paymentProviderLabel(provider: PaymentGatewayProvider | null | undefined): string {
  if (!provider) {
    return 'Gateway de Pagamento';
  }
  return PROVIDER_LABELS[provider] ?? provider;
}

/**
 * Persists strictly non-secret UI preferences (billing type & auto-issue flag)
 * across the Mercado Pago OAuth redirect round-trip. Never stores tokens, codes,
 * or state values.
 */
export function savePendingMercadoPagoPreferences(prefs: MercadoPagoInitialPreferences): void {
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    const record: StoredMercadoPagoPreferences = {
      default_billing_type: prefs.default_billing_type === 'BOLETO' ? 'BOLETO' : 'PIX',
      auto_issue_on_invoice_generation: Boolean(prefs.auto_issue_on_invoice_generation),
      saved_at: Date.now(),
    };
    sessionStorage.setItem(MP_PREFS_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage errors (e.g., private browsing quota) and fall back to defaults.
  }
}

/**
 * Reads and immediately removes any short-lived non-secret Mercado Pago UI
 * preferences saved before redirecting to OAuth.
 */
export function consumePendingMercadoPagoPreferences(): MercadoPagoInitialPreferences {
  const defaults: MercadoPagoInitialPreferences = {
    default_billing_type: 'PIX',
    auto_issue_on_invoice_generation: false,
  };

  if (typeof sessionStorage === 'undefined') {
    return defaults;
  }

  try {
    const raw = sessionStorage.getItem(MP_PREFS_STORAGE_KEY);
    sessionStorage.removeItem(MP_PREFS_STORAGE_KEY);
    if (!raw) {
      return defaults;
    }

    const parsed = JSON.parse(raw) as Partial<StoredMercadoPagoPreferences>;
    if (typeof parsed.saved_at !== 'number' || Date.now() - parsed.saved_at > MP_PREFS_TTL_MS) {
      return defaults;
    }

    return {
      default_billing_type: parsed.default_billing_type === 'BOLETO' ? 'BOLETO' : 'PIX',
      auto_issue_on_invoice_generation: Boolean(parsed.auto_issue_on_invoice_generation),
    };
  } catch {
    return defaults;
  }
}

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

  getOrganizationProfile(): Observable<OrganizationProfileResponse> {
    return this.api.get<OrganizationProfileResponse>('/organization/profile');
  }

  updateOrganizationProfile(
    payload: UpdateOrganizationProfileRequest,
  ): Observable<OrganizationProfileResponse> {
    return this.api.put<OrganizationProfileResponse>('/organization/profile', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getOrganizationLogoUrl(): Observable<OrganizationLogoURLResponse> {
    return this.api.get<OrganizationLogoURLResponse>('/organization/logo', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  uploadOrganizationLogo(file: File): Observable<OrganizationProfileResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return this.api.post<OrganizationProfileResponse>('/organization/logo', formData, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deleteOrganizationLogo(): Observable<OrganizationProfileResponse> {
    return this.api.delete<OrganizationProfileResponse>('/organization/logo', {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getPaymentGatewayConfig(
    provider?: PaymentGatewayProvider,
  ): Observable<PaymentGatewayConfigResponse> {
    return this.api.get<PaymentGatewayConfigResponse>('/settings/payment-gateway', {
      params: provider ? { provider } : undefined,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  upsertPaymentGatewayConfig(
    payload: UpsertPaymentGatewayConfigRequest,
  ): Observable<PaymentGatewayConfigResponse> {
    return this.api.put<PaymentGatewayConfigResponse>('/settings/payment-gateway', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deactivatePaymentGatewayConfig(provider?: PaymentGatewayProvider): Observable<void> {
    return this.api.delete<void>('/settings/payment-gateway', {
      params: provider ? { provider } : undefined,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  rotateWebhookSecret(): Observable<RotateWebhookSecretResponse> {
    return this.api.post<RotateWebhookSecretResponse>(
      '/settings/payment-gateway/rotate-webhook-secret',
      null,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  startMercadoPagoOAuth(): Observable<MercadoPagoAuthorizeResponse> {
    return this.api.get<MercadoPagoAuthorizeResponse>(
      '/settings/payment-gateway/mercadopago/authorize',
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }

  completeMercadoPagoOAuth(
    payload: MercadoPagoCallbackRequest,
  ): Observable<PaymentGatewayConfigResponse> {
    return this.api.post<PaymentGatewayConfigResponse>(
      '/settings/payment-gateway/mercadopago/callback',
      payload,
      {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      },
    );
  }
}
