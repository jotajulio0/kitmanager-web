import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthResponse, PortalAuthResponse } from '../api/api-types';
import { authInterceptor } from '../auth/auth.interceptor';
import { AuthStore } from '../auth/auth.store';
import { portalAuthInterceptor } from './portal-auth.interceptor';
import { PortalAuthStore } from './portal-auth.store';

function makePortalAuthResponse(
  token: string,
  mustChangePassword = false
): PortalAuthResponse {
  return {
    access_token: token,
    token_type: 'Bearer',
    expires_at: '2026-12-01T15:00:00Z',
    must_change_password: mustChangePassword,
    account: {
      id: '01937c10-0000-7000-8000-000000000100',
      organization_id: '01937c10-0000-7000-8000-000000000010',
      tenant_id: '01937c10-0000-7000-8000-000000000200',
      tenant_name: 'Maria Oliveira',
      email: 'maria@inquilino.com.br',
      must_change_password: mustChangePassword,
    },
  };
}

function makeStaffAuthResponse(token: string): AuthResponse {
  return {
    access_token: token,
    token_type: 'Bearer',
    expires_at: '2026-12-01T15:00:00Z',
    user: {
      id: '01937c10-0000-7000-8000-000000000001',
      organization_id: '01937c10-0000-7000-8000-000000000010',
      name: 'Ana Admin',
      email: 'ana@kitnets.com.br',
      role: 'ADMIN',
    },
  };
}

describe('portalAuthInterceptor & cross-portal token isolation', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let portalAuthStore: PortalAuthStore;
  let staffAuthStore: AuthStore;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, portalAuthInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    portalAuthStore = TestBed.inject(PortalAuthStore);
    staffAuthStore = TestBed.inject(AuthStore);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function seedPortalSession(token: string, mustChangePassword = false): void {
    portalAuthStore
      .login({ email: 'maria@inquilino.com.br', password: 'StrongPassword1' })
      .subscribe();
    const req = httpTesting.expectOne('/api/v1/portal/auth/login');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.withCredentials).toBe(true);
    req.flush(makePortalAuthResponse(token, mustChangePassword));
  }

  function seedStaffSession(token: string): void {
    staffAuthStore.login({ email: 'ana@kitnets.com.br', password: 'Password123' }).subscribe();
    const req = httpTesting.expectOne('/api/v1/auth/login');
    req.flush(makeStaffAuthResponse(token));
  }

  it('strictly isolates staff authInterceptor from /api/v1/portal/* and portalAuthInterceptor from staff /api/v1/*', () => {
    seedStaffSession('staff-jwt-token');
    seedPortalSession('tenant-portal-jwt-token');

    // Portal request MUST carry ONLY tenant portal JWT (staff authInterceptor skips /api/v1/portal/*)
    http.get('/api/v1/portal/summary').subscribe();
    const portalReq = httpTesting.expectOne('/api/v1/portal/summary');
    expect(portalReq.request.headers.get('Authorization')).toBe('Bearer tenant-portal-jwt-token');
    portalReq.flush({ unpaid_invoices_count: 0, open_tickets_count: 0 });

    // Staff request MUST carry ONLY staff JWT (portalAuthInterceptor skips non-portal paths)
    http.get('/api/v1/properties').subscribe();
    const staffReq = httpTesting.expectOne('/api/v1/properties');
    expect(staffReq.request.headers.get('Authorization')).toBe('Bearer staff-jwt-token');
    staffReq.flush({ data: [], limit: 20, offset: 0 });
  });

  it('does NOT send staff Bearer token to /api/v1/portal/* even when no portal session exists', () => {
    seedStaffSession('staff-jwt-token');

    http.get('/api/v1/portal/summary').subscribe();
    const portalReq = httpTesting.expectOne('/api/v1/portal/summary');
    expect(portalReq.request.headers.has('Authorization')).toBe(false);
    portalReq.flush({ unpaid_invoices_count: 0, open_tickets_count: 0 });
  });

  it('executes strictly ONE POST /api/v1/portal/auth/refresh when 3 concurrent portal requests return 401', () => {
    seedPortalSession('expired-portal-token');

    const results: unknown[] = [];
    http.get('/api/v1/portal/summary').subscribe((res) => results.push(res));
    http.get('/api/v1/portal/invoices').subscribe((res) => results.push(res));
    http.get('/api/v1/portal/tickets').subscribe((res) => results.push(res));

    const req1 = httpTesting.expectOne('/api/v1/portal/summary');
    const req2 = httpTesting.expectOne('/api/v1/portal/invoices');
    const req3 = httpTesting.expectOne('/api/v1/portal/tickets');

    req1.flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
    req2.flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
    req3.flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });

    // Strictly ONE portal refresh call and ZERO staff refresh calls
    expect(httpTesting.match('/api/v1/auth/refresh').length).toBe(0);
    const refreshCalls = httpTesting.match('/api/v1/portal/auth/refresh');
    expect(refreshCalls.length).toBe(1);
    expect(refreshCalls[0].request.method).toBe('POST');
    expect(refreshCalls[0].request.withCredentials).toBe(true);
    expect(refreshCalls[0].request.headers.has('Authorization')).toBe(false);

    refreshCalls[0].flush(makePortalAuthResponse('rotated-portal-token'));

    const retry1 = httpTesting.expectOne('/api/v1/portal/summary');
    const retry2 = httpTesting.expectOne('/api/v1/portal/invoices');
    const retry3 = httpTesting.expectOne('/api/v1/portal/tickets');

    expect(retry1.request.headers.get('Authorization')).toBe('Bearer rotated-portal-token');
    expect(retry2.request.headers.get('Authorization')).toBe('Bearer rotated-portal-token');
    expect(retry3.request.headers.get('Authorization')).toBe('Bearer rotated-portal-token');

    retry1.flush({ source: 'summary' });
    retry2.flush({ source: 'invoices' });
    retry3.flush({ source: 'tickets' });

    expect(results).toEqual([
      { source: 'summary' },
      { source: 'invoices' },
      { source: 'tickets' },
    ]);
    expect(portalAuthStore.accessToken()).toBe('rotated-portal-token');
  });

  it('clears portal session and redirects to /portal/login when portal refresh fails', () => {
    seedPortalSession('expired-portal-token');
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const errors: HttpErrorResponse[] = [];
    http.get('/api/v1/portal/summary').subscribe({ error: (e) => errors.push(e) });
    http.get('/api/v1/portal/leases').subscribe({ error: (e) => errors.push(e) });

    httpTesting
      .expectOne('/api/v1/portal/summary')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    httpTesting
      .expectOne('/api/v1/portal/leases')
      .flush({}, { status: 401, statusText: 'Unauthorized' });

    const refreshCalls = httpTesting.match('/api/v1/portal/auth/refresh');
    expect(refreshCalls.length).toBe(1);
    refreshCalls[0].flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(errors.length).toBe(2);
    expect(portalAuthStore.isAuthenticated()).toBe(false);
    expect(portalAuthStore.accessToken()).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith('/portal/login');
  });

  it('sets mustChangePassword=true and redirects to /portal/change-password on 403 password-change-required', () => {
    seedPortalSession('active-portal-token', false);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    let capturedError: HttpErrorResponse | null = null;
    http.get('/api/v1/portal/summary').subscribe({
      error: (err: HttpErrorResponse) => {
        capturedError = err;
      },
    });

    httpTesting.expectOne('/api/v1/portal/summary').flush(
      {
        type: 'https://kitmanager.local/errors/password-change-required',
        title: 'Password Change Required',
        status: 403,
        detail: 'You must change your temporary password before accessing the portal.',
      },
      { status: 403, statusText: 'Forbidden' }
    );

    expect(capturedError).not.toBeNull();
    expect(portalAuthStore.mustChangePassword()).toBe(true);
    expect(navigateSpy).toHaveBeenCalledWith('/portal/change-password');
  });
});
