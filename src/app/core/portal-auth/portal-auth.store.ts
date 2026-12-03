import { HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import {
  PortalAuthResponse,
  PortalChangePasswordRequest,
  PortalLoginRequest,
  PortalProfileResponse,
} from '../api/api-types';
import { SKIP_ERROR_TOAST } from '../api/http-context.tokens';

export interface PortalTenantProfile {
  accountId: string;
  tenantId: string;
  organizationId: string;
  organizationName: string;
  fullName: string;
  email: string;
  cpfMasked: string;
  phone: string;
  mustChangePassword: boolean;
  whatsappNotificationsEnabled: boolean | null;
}

@Injectable({ providedIn: 'root' })
export class PortalAuthStore {
  private readonly api = inject(ApiClientService);
  private readonly router = inject(Router);

  /**
   * Tenant portal access token is kept strictly in memory — NEVER persisted
   * to localStorage or sessionStorage. Reloads on /portal/* restore the session
   * via the isolated HttpOnly refresh cookie (`kitnets_tenant_refresh_token`,
   * Path=/api/v1/portal/auth).
   */
  private readonly _accessToken = signal<string | null>(null);
  private readonly _tenantProfile = signal<PortalTenantProfile | null>(null);
  private readonly _initialized = signal<boolean>(false);

  private refreshInFlight$: Observable<PortalAuthResponse> | null = null;
  private profileInFlight$: Observable<PortalProfileResponse | null> | null = null;

  readonly accessToken = this._accessToken.asReadonly();
  readonly tenantProfile = this._tenantProfile.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly isAuthenticated = computed(
    () => this._accessToken() !== null && this._tenantProfile() !== null
  );
  readonly mustChangePassword = computed(() => this._tenantProfile()?.mustChangePassword ?? false);

  login(payload: PortalLoginRequest): Observable<PortalAuthResponse> {
    return this.api
      .post<PortalAuthResponse>('/portal/auth/login', payload, {
        withCredentials: true,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(tap((response) => this.applyAuthResponse(response)));
  }

  changePassword(payload: PortalChangePasswordRequest): Observable<PortalAuthResponse> {
    return this.api
      .post<PortalAuthResponse>('/portal/auth/change-password', payload, {
        withCredentials: true,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(tap((response) => this.applyAuthResponse(response)));
  }

  /**
   * Silently restores the in-memory portal session using the isolated HttpOnly
   * cookie scoped to `/api/v1/portal/auth` without throwing or showing toasts.
   */
  refreshSession(): Observable<PortalAuthResponse | null> {
    return this.executeRefresh().pipe(
      catchError(() => {
        this.clearSession();
        return of(null);
      }),
      finalize(() => this._initialized.set(true))
    );
  }

  /**
   * Used by `portalAuthInterceptor` to rotate the portal refresh cookie and
   * obtain a fresh access token. Propagates errors so the interceptor redirects
   * to `/portal/login`.
   */
  refreshAccessToken(): Observable<string> {
    return this.executeRefresh().pipe(map((response) => response.access_token));
  }

  /**
   * Fetches `/api/v1/portal/me` to enrich landlord organizationName, masked CPF,
   * and phone in the in-memory profile. Safe to call even while
   * `mustChangePassword` is true.
   */
  loadProfile(): Observable<PortalProfileResponse | null> {
    if (!this.isAuthenticated()) {
      return of(null);
    }

    if (!this.profileInFlight$) {
      this.profileInFlight$ = this.api
        .get<PortalProfileResponse>('/portal/me', {
          context: new HttpContext().set(SKIP_ERROR_TOAST, true),
        })
        .pipe(
          tap((profile) => this.applyProfileResponse(profile)),
          catchError(() => of(null)),
          finalize(() => {
            this.profileInFlight$ = null;
          }),
          shareReplay(1)
        );
    }

    return this.profileInFlight$;
  }

  markPasswordChangeRequired(): void {
    this._tenantProfile.update((current) =>
      current ? { ...current, mustChangePassword: true } : current
    );
  }

  setWhatsappNotificationsEnabled(enabled: boolean): void {
    this._tenantProfile.update((current) =>
      current ? { ...current, whatsappNotificationsEnabled: enabled } : current
    );
  }

  logout(): Observable<void> {
    return this.api
      .post<void>('/portal/auth/logout', null, {
        withCredentials: true,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        catchError(() => of(undefined)),
        finalize(() => {
          this.clearSession();
          void this.router.navigateByUrl('/portal/login');
        })
      );
  }

  clearSession(): void {
    this._accessToken.set(null);
    this._tenantProfile.set(null);
  }

  private executeRefresh(): Observable<PortalAuthResponse> {
    if (!this.refreshInFlight$) {
      this.refreshInFlight$ = this.api
        .post<PortalAuthResponse>('/portal/auth/refresh', null, {
          withCredentials: true,
          context: new HttpContext().set(SKIP_ERROR_TOAST, true),
        })
        .pipe(
          tap((response) => this.applyAuthResponse(response)),
          finalize(() => {
            this.refreshInFlight$ = null;
          }),
          shareReplay(1)
        );
    }

    return this.refreshInFlight$;
  }

  private applyAuthResponse(response: PortalAuthResponse): void {
    const previous = this._tenantProfile();
    const sameAccount = previous?.accountId === response.account.id;

    this._accessToken.set(response.access_token);
    this._tenantProfile.set({
      accountId: response.account.id,
      tenantId: response.account.tenant_id,
      organizationId: response.account.organization_id,
      organizationName: sameAccount ? (previous?.organizationName ?? '') : '',
      fullName: response.account.tenant_name,
      email: response.account.email,
      cpfMasked: sameAccount ? (previous?.cpfMasked ?? '') : '',
      phone: sameAccount ? (previous?.phone ?? '') : '',
      mustChangePassword: response.must_change_password,
      whatsappNotificationsEnabled: sameAccount
        ? (previous?.whatsappNotificationsEnabled ?? null)
        : null,
    });
    this._initialized.set(true);
  }

  private applyProfileResponse(profile: PortalProfileResponse): void {
    const previous = this._tenantProfile();
    this._tenantProfile.set({
      accountId: profile.account_id,
      tenantId: profile.tenant_id,
      organizationId: previous?.organizationId ?? '',
      organizationName: profile.organization_name,
      fullName: profile.full_name,
      email: profile.email,
      cpfMasked: profile.cpf_masked,
      phone: profile.phone,
      mustChangePassword: profile.must_change_password,
      whatsappNotificationsEnabled: profile.whatsapp_notifications_enabled,
    });
  }
}
