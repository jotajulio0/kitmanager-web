import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom, isObservable } from 'rxjs';
import { PortalAuthResponse } from '../api/api-types';
import { portalAuthGuard } from './portal-auth.guard';
import { PortalAuthStore } from './portal-auth.store';
import { portalGuestGuard } from './portal-guest.guard';
import { portalPasswordChangedGuard } from './portal-password-changed.guard';

function makeAuthResp(mustChangePassword: boolean): PortalAuthResponse {
  return {
    access_token: 'portal-token',
    token_type: 'Bearer',
    expires_at: '2026-12-01T15:00:00Z',
    must_change_password: mustChangePassword,
    account: {
      id: 'acc-1',
      organization_id: 'org-1',
      tenant_id: 'ten-1',
      tenant_name: 'Maria Oliveira',
      email: 'maria@inquilino.com.br',
      must_change_password: mustChangePassword,
    },
  };
}

describe('Tenant Portal route guards', () => {
  let httpTesting: HttpTestingController;
  let portalAuthStore: PortalAuthStore;
  let router: Router;

  const dummyRoute = {} as ActivatedRouteSnapshot;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    portalAuthStore = TestBed.inject(PortalAuthStore);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function seedPortalLogin(mustChangePassword: boolean): void {
    portalAuthStore
      .login({ email: 'maria@inquilino.com.br', password: 'Password1234' })
      .subscribe();
    httpTesting.expectOne('/api/v1/portal/auth/login').flush(makeAuthResp(mustChangePassword));
  }

  describe('portalPasswordChangedGuard', () => {
    it('blocks portal routes and redirects to /portal/change-password when mustChangePassword is true', () => {
      seedPortalLogin(true);

      const result = TestBed.runInInjectionContext(() =>
        portalPasswordChangedGuard(dummyRoute, { url: '/portal/home' } as RouterStateSnapshot)
      );

      expect(result instanceof UrlTree).toBe(true);
      expect(router.serializeUrl(result as UrlTree)).toBe('/portal/change-password');
    });

    it('allows portal routes when mustChangePassword is false', () => {
      seedPortalLogin(false);

      const result = TestBed.runInInjectionContext(() =>
        portalPasswordChangedGuard(dummyRoute, { url: '/portal/home' } as RouterStateSnapshot)
      );

      expect(result).toBe(true);
    });
  });

  describe('portalAuthGuard', () => {
    it('attempts silent portal refresh when uninitialized and restores session without calling staff refresh', async () => {
      const guardResult = TestBed.runInInjectionContext(() =>
        portalAuthGuard(dummyRoute, { url: '/portal/invoices' } as RouterStateSnapshot)
      );

      expect(isObservable(guardResult)).toBe(true);
      const resultPromise = firstValueFrom(guardResult as Observable<boolean | UrlTree>);

      expect(httpTesting.match('/api/v1/auth/refresh').length).toBe(0);
      const refreshReq = httpTesting.expectOne('/api/v1/portal/auth/refresh');
      expect(refreshReq.request.withCredentials).toBe(true);
      refreshReq.flush(makeAuthResp(false));

      const resolved = await resultPromise;
      expect(resolved).toBe(true);
      expect(portalAuthStore.isAuthenticated()).toBe(true);
    });

    it('redirects unauthenticated users to /portal/login preserving returnUrl', async () => {
      const guardResult = TestBed.runInInjectionContext(() =>
        portalAuthGuard(dummyRoute, { url: '/portal/invoices' } as RouterStateSnapshot)
      );

      const resultPromise = firstValueFrom(guardResult as Observable<boolean | UrlTree>);
      httpTesting
        .expectOne('/api/v1/portal/auth/refresh')
        .flush({}, { status: 401, statusText: 'Unauthorized' });

      const resolved = await resultPromise;
      expect(resolved instanceof UrlTree).toBe(true);
      expect(router.serializeUrl(resolved as UrlTree)).toBe(
        '/portal/login?returnUrl=%2Fportal%2Finvoices'
      );
    });
  });

  describe('portalGuestGuard', () => {
    it('redirects authenticated tenant with mustChangePassword=true to /portal/change-password', () => {
      seedPortalLogin(true);

      const result = TestBed.runInInjectionContext(() =>
        portalGuestGuard(dummyRoute, { url: '/portal/login' } as RouterStateSnapshot)
      );

      expect(result instanceof UrlTree).toBe(true);
      expect(router.serializeUrl(result as UrlTree)).toBe('/portal/change-password');
    });

    it('redirects authenticated tenant with mustChangePassword=false to /portal/home', () => {
      seedPortalLogin(false);

      const result = TestBed.runInInjectionContext(() =>
        portalGuestGuard(dummyRoute, { url: '/portal/login' } as RouterStateSnapshot)
      );

      expect(result instanceof UrlTree).toBe(true);
      expect(router.serializeUrl(result as UrlTree)).toBe('/portal/home');
    });
  });
});
