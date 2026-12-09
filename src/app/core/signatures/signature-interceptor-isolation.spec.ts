import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { AuthResponse, PortalAuthResponse } from '../api/api-types';
import { authInterceptor } from '../auth/auth.interceptor';
import { AuthStore } from '../auth/auth.store';
import { errorInterceptor } from '../auth/error.interceptor';
import { portalAuthInterceptor } from '../portal-auth/portal-auth.interceptor';
import { PortalAuthStore } from '../portal-auth/portal-auth.store';
import { PortalSignatureApiService } from './portal-signature-api.service';
import { PublicSignatureApiService } from './public-signature-api.service';
import { SignatureApiService } from './signature-api.service';

function makeStaffAuthResponse(token: string): AuthResponse {
  return {
    access_token: token,
    token_type: 'Bearer',
    expires_at: '2026-12-09T15:00:00Z',
    user: {
      id: '01937c10-0000-7000-8000-000000000001',
      organization_id: '01937c10-0000-7000-8000-000000000010',
      name: 'Ana Admin',
      email: 'ana@kitnets.com.br',
      role: 'ADMIN',
    },
  };
}

function makePortalAuthResponse(token: string): PortalAuthResponse {
  return {
    access_token: token,
    token_type: 'Bearer',
    expires_at: '2026-12-09T15:00:00Z',
    must_change_password: false,
    account: {
      id: '01937c10-0000-7000-8000-000000000100',
      organization_id: '01937c10-0000-7000-8000-000000000010',
      tenant_id: '01937c10-0000-7000-8000-000000000200',
      tenant_name: 'Maria Oliveira',
      email: 'maria@inquilino.com.br',
      must_change_password: false,
    },
  };
}

describe('Signature HTTP Interceptor Isolation (Staff vs Portal vs Public)', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let staffAuthStore: AuthStore;
  let portalAuthStore: PortalAuthStore;
  let router: Router;
  let staffApi: SignatureApiService;
  let portalApi: PortalSignatureApiService;
  let publicApi: PublicSignatureApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        provideHttpClient(
          withInterceptors([authInterceptor, portalAuthInterceptor, errorInterceptor]),
        ),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    staffAuthStore = TestBed.inject(AuthStore);
    portalAuthStore = TestBed.inject(PortalAuthStore);
    router = TestBed.inject(Router);
    staffApi = TestBed.inject(SignatureApiService);
    portalApi = TestBed.inject(PortalSignatureApiService);
    publicApi = TestBed.inject(PublicSignatureApiService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function seedBothSessions(): void {
    staffAuthStore.login({ email: 'ana@kitnets.com.br', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush(makeStaffAuthResponse('staff-jwt-token'));

    portalAuthStore
      .login({ email: 'maria@inquilino.com.br', password: 'StrongPassword1' })
      .subscribe();
    httpTesting
      .expectOne('/api/v1/portal/auth/login')
      .flush(makePortalAuthResponse('portal-jwt-token'));
  }

  it('strictly isolates Staff JWT, Portal JWT, and unauthenticated Public calls when both sessions are active', () => {
    seedBothSessions();

    // Staff endpoint MUST receive ONLY Staff Bearer token
    staffApi.listEnvelopes().subscribe();
    const staffReq = httpTesting.expectOne('/api/v1/signatures');
    expect(staffReq.request.headers.get('Authorization')).toBe('Bearer staff-jwt-token');
    staffReq.flush({ data: [], total: 0, limit: 20, offset: 0 });

    // Portal endpoint MUST receive ONLY Portal Bearer token
    portalApi.listEnvelopes().subscribe();
    const portalReq = httpTesting.expectOne('/api/v1/portal/signatures');
    expect(portalReq.request.headers.get('Authorization')).toBe('Bearer portal-jwt-token');
    portalReq.flush({ data: [], total: 0, limit: 20, offset: 0 });

    // Public endpoints MUST NEVER receive ANY Bearer token or credentials
    publicApi.getPublicEnvelope('public-token-1').subscribe();
    const pubReq = httpTesting.expectOne('/api/v1/public/signatures/public-token-1');
    expect(pubReq.request.headers.has('Authorization')).toBe(false);
    expect(pubReq.request.withCredentials).toBe(false);
    pubReq.flush({ envelope_id: 'env-1' });

    publicApi.verifyByHash('a'.repeat(64)).subscribe();
    const verifyReq = httpTesting.expectOne(`/api/v1/signatures/verify/${'a'.repeat(64)}`);
    expect(verifyReq.request.headers.has('Authorization')).toBe(false);
    expect(verifyReq.request.withCredentials).toBe(false);
    verifyReq.flush({ valid: true });
  });

  it('blocks Authorization headers on public signature paths even for raw HttpClient requests without SKIP_AUTH_INTERCEPTOR', () => {
    seedBothSessions();

    http.get('/api/v1/public/signatures/raw-token').subscribe();
    const rawPublic = httpTesting.expectOne('/api/v1/public/signatures/raw-token');
    expect(rawPublic.request.headers.has('Authorization')).toBe(false);
    rawPublic.flush({ envelope_id: 'env-raw' });

    http.get('/api/v1/signatures/verify/deadbeef?source=qr').subscribe();
    const rawVerify = httpTesting.expectOne('/api/v1/signatures/verify/deadbeef?source=qr');
    expect(rawVerify.request.headers.has('Authorization')).toBe(false);
    rawVerify.flush({ valid: true });
  });

  it('never triggers token refresh, session clear, or login redirects on 401/404/410/429 from public signature endpoints', () => {
    seedBothSessions();
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const statuses = [401, 404, 410, 429] as const;
    const receivedStatuses: number[] = [];

    for (const status of statuses) {
      publicApi.getPublicEnvelope(`token-${status}`).subscribe({
        error: (err: HttpErrorResponse) => receivedStatuses.push(err.status),
      });
      const req = httpTesting.expectOne(`/api/v1/public/signatures/token-${status}`);
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({ status, title: 'Error' }, { status, statusText: 'Error' });
    }

    // Also test 401 on raw verify endpoint without SKIP_AUTH_INTERCEPTOR
    http.get('/api/v1/signatures/verify/abc123').subscribe({
      error: (err: HttpErrorResponse) => receivedStatuses.push(err.status),
    });
    const verifyReq = httpTesting.expectOne('/api/v1/signatures/verify/abc123');
    expect(verifyReq.request.headers.has('Authorization')).toBe(false);
    verifyReq.flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });

    expect(receivedStatuses).toEqual([401, 404, 410, 429, 401]);
    expect(httpTesting.match('/api/v1/auth/refresh').length).toBe(0);
    expect(httpTesting.match('/api/v1/portal/auth/refresh').length).toBe(0);
    expect(staffAuthStore.isAuthenticated()).toBe(true);
    expect(portalAuthStore.isAuthenticated()).toBe(true);
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});
