import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, Subject, catchError, switchMap, take, throwError } from 'rxjs';
import { IS_AUTH_RETRY, SKIP_AUTH_INTERCEPTOR } from '../api/http-context.tokens';
import { isPublicSignatureApiPath } from '../api/public-endpoint.util';
import { AuthStore } from './auth.store';

const PUBLIC_AUTH_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/refresh',
] as const;

function isApiV1Request(url: string): boolean {
  return url.startsWith('/api/v1/') || url.includes('/api/v1/');
}

function isPortalApiRequest(url: string): boolean {
  return url.startsWith('/api/v1/portal/') || url.includes('/api/v1/portal/');
}

function isExcludedAuthPath(url: string): boolean {
  return PUBLIC_AUTH_PATHS.some((path) => url.includes(path));
}

function withBearerToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
  });
}

/**
 * Injectable Refresh Token Lock coordinator.
 *
 * The Go backend enforces Refresh Token Rotation with Reuse Detection: two
 * simultaneous `POST /api/v1/auth/refresh` requests using the same cookie revoke
 * the entire token family. Keeping the lock in a root-scoped service ensures
 * strict single-flight refresh in production AND clean test isolation per TestBed.
 */
@Injectable({ providedIn: 'root' })
export class AuthRefreshCoordinator {
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);

  private isRefreshing = false;
  private refreshResult$ = new Subject<string | null>();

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

    return this.authStore.refreshAccessToken().pipe(
      switchMap((newToken) => {
        this.isRefreshing = false;
        this.refreshResult$.next(newToken);
        return next(this.buildRetryRequest(req, newToken));
      }),
      catchError((refreshErr) => {
        this.isRefreshing = false;
        this.authStore.clearSession();
        this.refreshResult$.next(null);
        void this.router.navigateByUrl('/login');
        return throwError(() => refreshErr);
      }),
    );
  }

  private buildRetryRequest(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
    return withBearerToken(req, token).clone({
      context: req.context.set(IS_AUTH_RETRY, true),
    });
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (
    req.context.get(SKIP_AUTH_INTERCEPTOR) ||
    !isApiV1Request(req.url) ||
    isPortalApiRequest(req.url) ||
    isExcludedAuthPath(req.url) ||
    isPublicSignatureApiPath(req.url)
  ) {
    return next(req);
  }

  const authStore = inject(AuthStore);
  const refreshCoordinator = inject(AuthRefreshCoordinator);

  const token = authStore.accessToken();
  const authenticatedReq = token ? withBearerToken(req, token) : req;

  return next(authenticatedReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !authenticatedReq.context.get(IS_AUTH_RETRY)
      ) {
        return refreshCoordinator.handleUnauthorized(
          authenticatedReq,
          (retried) => next(retried),
          error,
        ) as ReturnType<typeof next>;
      }

      return throwError(() => error);
    }),
  );
};
