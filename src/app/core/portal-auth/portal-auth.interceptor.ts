import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subject, catchError, switchMap, take, throwError } from 'rxjs';
import { IS_PORTAL_AUTH_RETRY, SKIP_AUTH_INTERCEPTOR } from '../api/http-context.tokens';
import { parseProblemDetail } from '../api/problem-detail.util';
import { isPublicSignatureApiPath } from '../api/public-endpoint.util';
import { PortalAuthStore } from './portal-auth.store';

const PUBLIC_PORTAL_AUTH_PATHS = [
  '/api/v1/portal/auth/login',
  '/api/v1/portal/auth/refresh',
  '/api/v1/portal/auth/logout',
] as const;

function isPortalApiRequest(url: string): boolean {
  return url.startsWith('/api/v1/portal/') || url.includes('/api/v1/portal/');
}

function isPublicPortalAuthPath(url: string): boolean {
  return PUBLIC_PORTAL_AUTH_PATHS.some((path) => url.includes(path));
}

function withPortalBearerToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
  });
}

/**
 * Injectable Refresh Token Lock coordinator strictly for Tenant Portal sessions.
 *
 * The backend enforces Refresh Token Rotation with Reuse Detection on
 * `tenant_refresh_tokens`: parallel `POST /api/v1/portal/auth/refresh` calls
 * using the same cookie would revoke the entire session family.
 */
@Injectable({ providedIn: 'root' })
export class PortalAuthRefreshCoordinator {
  private readonly portalAuthStore = inject(PortalAuthStore);
  private readonly router = inject(Router);

  private isRefreshing = false;
  private readonly refreshResult$ = new Subject<string | null>();

  handleUnauthorized(
    req: HttpRequest<unknown>,
    next: (request: HttpRequest<unknown>) => Observable<never> | Observable<unknown>,
    originalError: HttpErrorResponse,
  ): Observable<unknown> {
    if (this.isRefreshing) {
      return this.refreshResult$.pipe(
        take(1),
        switchMap((newToken) => {
          if (!newToken) {
            return throwError(() => originalError);
          }
          return next(this.buildRetryRequest(req, newToken));
        }),
      );
    }

    this.isRefreshing = true;

    return this.portalAuthStore.refreshAccessToken().pipe(
      switchMap((newToken) => {
        this.isRefreshing = false;
        this.refreshResult$.next(newToken);
        return next(this.buildRetryRequest(req, newToken));
      }),
      catchError((refreshErr) => {
        this.isRefreshing = false;
        this.portalAuthStore.clearSession();
        this.refreshResult$.next(null);
        void this.router.navigateByUrl('/portal/login');
        return throwError(() => refreshErr);
      }),
    );
  }

  private buildRetryRequest(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
    return withPortalBearerToken(req, token).clone({
      context: req.context.set(IS_PORTAL_AUTH_RETRY, true),
    });
  }
}

export const portalAuthInterceptor: HttpInterceptorFn = (req, next) => {
  if (
    req.context.get(SKIP_AUTH_INTERCEPTOR) ||
    !isPortalApiRequest(req.url) ||
    isPublicPortalAuthPath(req.url) ||
    isPublicSignatureApiPath(req.url)
  ) {
    return next(req);
  }

  const portalAuthStore = inject(PortalAuthStore);
  const refreshCoordinator = inject(PortalAuthRefreshCoordinator);
  const router = inject(Router);

  const token = portalAuthStore.accessToken();
  const authenticatedReq = token ? withPortalBearerToken(req, token) : req;

  return next(authenticatedReq).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 401 && !authenticatedReq.context.get(IS_PORTAL_AUTH_RETRY)) {
          return refreshCoordinator.handleUnauthorized(
            authenticatedReq,
            (retried) => next(retried),
            error,
          ) as ReturnType<typeof next>;
        }

        if (error.status === 403) {
          const problem = parseProblemDetail(error);
          if (problem.type?.includes('password-change-required')) {
            portalAuthStore.markPasswordChangeRequired();
            void router.navigateByUrl('/portal/change-password');
          }
        }
      }

      return throwError(() => error);
    }),
  );
};
