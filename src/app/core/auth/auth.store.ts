import { HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import { AuthResponse, LoginRequest, RegisterRequest, UserRole } from '../api/api-types';
import { SKIP_ERROR_TOAST } from '../api/http-context.tokens';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
}

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly api = inject(ApiClientService);
  private readonly router = inject(Router);

  /**
   * Access token is kept strictly in memory — NEVER persisted to localStorage
   * or sessionStorage. Reloads restore the session via the backend's HttpOnly
   * refresh cookie (`kitnets_refresh_token`).
   */
  private readonly _accessToken = signal<string | null>(null);
  private readonly _user = signal<AuthUser | null>(null);
  private readonly _initialized = signal<boolean>(false);

  private refreshInFlight$: Observable<AuthResponse> | null = null;

  readonly accessToken = this._accessToken.asReadonly();
  readonly user = this._user.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly isAuthenticated = computed(() => this._accessToken() !== null && this._user() !== null);

  login(payload: LoginRequest): Observable<AuthResponse> {
    return this.api
      .post<AuthResponse>('/auth/login', payload, {
        withCredentials: true,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(tap((response) => this.applyAuthResponse(response)));
  }

  register(payload: RegisterRequest): Observable<AuthResponse> {
    return this.api
      .post<AuthResponse>('/auth/register', payload, {
        withCredentials: true,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(tap((response) => this.applyAuthResponse(response)));
  }

  /**
   * Called once on application bootstrap via `provideAppInitializer`.
   * Silently restores the in-memory session using the HttpOnly refresh cookie
   * without throwing or showing error toasts when unauthenticated.
   */
  refreshSession(): Observable<AuthResponse | null> {
    return this.executeRefresh().pipe(
      catchError(() => {
        this.clearSession();
        return of(null);
      }),
      finalize(() => this._initialized.set(true))
    );
  }

  /**
   * Used by `authInterceptor` to rotate the refresh cookie and obtain a fresh
   * access token. Propagates errors so the interceptor can redirect to `/login`.
   */
  refreshAccessToken(): Observable<string> {
    return this.executeRefresh().pipe(map((response) => response.access_token));
  }

  logout(): Observable<void> {
    return this.api
      .post<void>('/auth/logout', null, {
        withCredentials: true,
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        catchError(() => of(undefined)),
        finalize(() => {
          this.clearSession();
          void this.router.navigateByUrl('/login');
        })
      );
  }

  clearSession(): void {
    this._accessToken.set(null);
    this._user.set(null);
  }

  hasRole(roles: UserRole | readonly UserRole[]): boolean {
    const currentUser = this._user();
    if (!currentUser) {
      return false;
    }

    const allowed = Array.isArray(roles) ? roles : [roles];
    return allowed.includes(currentUser.role);
  }

  private executeRefresh(): Observable<AuthResponse> {
    if (!this.refreshInFlight$) {
      this.refreshInFlight$ = this.api
        .post<AuthResponse>('/auth/refresh', null, {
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

  private applyAuthResponse(response: AuthResponse): void {
    const previousOrgName = this._user()?.organizationName ?? '';
    const organizationName = response.organization?.name ?? previousOrgName;

    this._accessToken.set(response.access_token);
    this._user.set({
      id: response.user.id,
      name: response.user.name,
      email: response.user.email,
      role: response.user.role,
      organizationId: response.user.organization_id,
      organizationName,
    });
    this._initialized.set(true);
  }
}
