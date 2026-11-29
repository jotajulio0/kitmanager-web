import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthResponse } from '../api/api-types';
import { authInterceptor } from './auth.interceptor';
import { AuthStore } from './auth.store';

function makeAuthResponse(token: string): AuthResponse {
  return {
    access_token: token,
    token_type: 'Bearer',
    expires_at: '2026-11-29T23:00:00Z',
    user: {
      id: '01937c10-0000-7000-8000-000000000001',
      organization_id: '01937c10-0000-7000-8000-000000000010',
      name: 'Ana Admin',
      email: 'ana@kitnets.com.br',
      role: 'ADMIN',
    },
    organization: {
      id: '01937c10-0000-7000-8000-000000000010',
      name: 'Residencial Flores',
      document_type: 'CPF',
    },
  };
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function seedAuthenticatedSession(token: string): void {
    authStore.login({ email: 'ana@kitnets.com.br', password: 'Password123' }).subscribe();
    const loginReq = httpTesting.expectOne('/api/v1/auth/login');
    expect(loginReq.request.headers.has('Authorization')).toBe(false);
    expect(loginReq.request.withCredentials).toBe(true);
    loginReq.flush(makeAuthResponse(token));
  }

  it('attaches Bearer token to protected /api/v1 requests and skips auth endpoints', () => {
    seedAuthenticatedSession('initial-token');

    http.get('/api/v1/properties').subscribe();
    const protectedReq = httpTesting.expectOne('/api/v1/properties');
    expect(protectedReq.request.headers.get('Authorization')).toBe('Bearer initial-token');
    protectedReq.flush({ data: [], limit: 20, offset: 0 });
  });

  it('executes strictly ONE POST /api/v1/auth/refresh when 3 concurrent requests return 401', () => {
    seedAuthenticatedSession('expired-token');

    const results: unknown[] = [];

    http.get('/api/v1/properties').subscribe((res) => results.push(res));
    http.get('/api/v1/units').subscribe((res) => results.push(res));
    http.get('/api/v1/dashboard/summary').subscribe((res) => results.push(res));

    const req1 = httpTesting.expectOne('/api/v1/properties');
    const req2 = httpTesting.expectOne('/api/v1/units');
    const req3 = httpTesting.expectOne('/api/v1/dashboard/summary');

    // All 3 parallel requests fail with 401 Unauthorized.
    req1.flush({ title: 'Unauthorized', status: 401 }, { status: 401, statusText: 'Unauthorized' });
    req2.flush({ title: 'Unauthorized', status: 401 }, { status: 401, statusText: 'Unauthorized' });
    req3.flush({ title: 'Unauthorized', status: 401 }, { status: 401, statusText: 'Unauthorized' });

    // Strictly ONE refresh call must be in flight to prevent Reuse Detection revocation.
    const refreshCalls = httpTesting.match('/api/v1/auth/refresh');
    expect(refreshCalls.length).toBe(1);
    expect(refreshCalls[0].request.method).toBe('POST');
    expect(refreshCalls[0].request.withCredentials).toBe(true);
    expect(refreshCalls[0].request.headers.has('Authorization')).toBe(false);

    // Flush the single rotated refresh response.
    refreshCalls[0].flush(makeAuthResponse('rotated-fresh-token'));

    // All 3 original requests must be retried with the rotated access token.
    const retry1 = httpTesting.expectOne('/api/v1/properties');
    const retry2 = httpTesting.expectOne('/api/v1/units');
    const retry3 = httpTesting.expectOne('/api/v1/dashboard/summary');

    expect(retry1.request.headers.get('Authorization')).toBe('Bearer rotated-fresh-token');
    expect(retry2.request.headers.get('Authorization')).toBe('Bearer rotated-fresh-token');
    expect(retry3.request.headers.get('Authorization')).toBe('Bearer rotated-fresh-token');

    retry1.flush({ source: 'properties' });
    retry2.flush({ source: 'units' });
    retry3.flush({ source: 'dashboard' });

    expect(results).toEqual([
      { source: 'properties' },
      { source: 'units' },
      { source: 'dashboard' },
    ]);
    expect(authStore.accessToken()).toBe('rotated-fresh-token');
  });

  it('clears in-memory auth state and redirects to /login when refresh fails', () => {
    seedAuthenticatedSession('expired-token');
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const errors: HttpErrorResponse[] = [];
    http.get('/api/v1/properties').subscribe({ error: (err) => errors.push(err) });
    http.get('/api/v1/units').subscribe({ error: (err) => errors.push(err) });

    httpTesting
      .expectOne('/api/v1/properties')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    httpTesting.expectOne('/api/v1/units').flush({}, { status: 401, statusText: 'Unauthorized' });

    const refreshCalls = httpTesting.match('/api/v1/auth/refresh');
    expect(refreshCalls.length).toBe(1);
    refreshCalls[0].flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(errors.length).toBe(2);
    expect(authStore.isAuthenticated()).toBe(false);
    expect(authStore.accessToken()).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith('/login');
  });
});
