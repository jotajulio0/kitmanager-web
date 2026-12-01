import { HttpInterceptorFn, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { authInterceptor } from '../auth/auth.interceptor';
import { AuthStore } from '../auth/auth.store';
import { errorInterceptor } from '../auth/error.interceptor';
import { ViaCepLookupResult, ViaCepService } from './viacep.service';

describe('ViaCepService', () => {
  let service: ViaCepService;
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;
  let messageService: MessageService;
  let interceptorSpy: ReturnType<typeof vi.fn<(url: string) => void>>;

  beforeEach(() => {
    interceptorSpy = vi.fn<(url: string) => void>();
    const sentinelInterceptor: HttpInterceptorFn = (req, next) => {
      interceptorSpy(req.url);
      return next(
        req.clone({
          setHeaders: {
            Authorization: 'Bearer leaked-token',
          },
        })
      );
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        MessageService,
        provideHttpClient(
          withInterceptors([authInterceptor, errorInterceptor, sentinelInterceptor])
        ),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(ViaCepService);
    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);
    messageService = TestBed.inject(MessageService);
  });

  afterEach(() => {
    vi.useRealTimers();
    httpTesting.verify();
  });

  it('returns found with city and state, strips formatting, and caches subsequent lookups', () => {
    const results: ViaCepLookupResult[] = [];

    service.lookup('01310-100').subscribe((res) => results.push(res));

    const req = httpTesting.expectOne('https://viacep.com.br/ws/01310100/json/');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({
      cep: '01310-100',
      logradouro: 'Avenida Paulista',
      complemento: 'até 610 - lado par',
      bairro: 'Bela Vista',
      localidade: 'São Paulo',
      uf: 'SP',
    });

    // Second call with raw digits hits the in-memory cache without another HTTP request.
    service.lookup('01310100').subscribe((res) => results.push(res));
    httpTesting.expectNone('https://viacep.com.br/ws/01310100/json/');

    expect(results).toEqual([
      {
        status: 'found',
        address: {
          cep: '01310-100',
          street: 'Avenida Paulista',
          neighborhood: 'Bela Vista',
          city: 'São Paulo',
          state: 'SP',
          complement: 'até 610 - lado par',
        },
      },
      {
        status: 'found',
        address: {
          cep: '01310-100',
          street: 'Avenida Paulista',
          neighborhood: 'Bela Vista',
          city: 'São Paulo',
          state: 'SP',
          complement: 'até 610 - lado par',
        },
      },
    ]);
  });

  it('returns invalid_format immediately without issuing an HTTP request when CEP does not have 8 digits', () => {
    const results: ViaCepLookupResult[] = [];

    service.lookup('01310-10').subscribe((res) => results.push(res));
    service.lookup('').subscribe((res) => results.push(res));

    expect(results).toEqual([{ status: 'invalid_format' }, { status: 'invalid_format' }]);
  });

  it('maps HTTP 200 { erro: true } and { erro: "true" } to not_found', () => {
    const results: ViaCepLookupResult[] = [];

    service.lookup('00000-000').subscribe((res) => results.push(res));
    httpTesting.expectOne('https://viacep.com.br/ws/00000000/json/').flush({ erro: true });

    service.lookup('99999-999').subscribe((res) => results.push(res));
    httpTesting.expectOne('https://viacep.com.br/ws/99999999/json/').flush({ erro: 'true' });

    expect(results).toEqual([{ status: 'not_found' }, { status: 'not_found' }]);
  });

  it('maps network failures and timeouts to unavailable without triggering global error toasts', () => {
    const toastSpy = vi.spyOn(messageService, 'add');
    const results: ViaCepLookupResult[] = [];

    service.lookup('20040-020').subscribe((res) => results.push(res));
    httpTesting
      .expectOne('https://viacep.com.br/ws/20040020/json/')
      .error(new ProgressEvent('error'));

    expect(results).toEqual([{ status: 'unavailable' }]);
    expect(toastSpy).not.toHaveBeenCalled();

    // Unavailable responses must NOT be cached so retries can succeed once ViaCEP recovers.
    service.lookup('20040-020').subscribe((res) => results.push(res));
    httpTesting.expectOne('https://viacep.com.br/ws/20040020/json/').flush({
      cep: '20040-020',
      logradouro: 'Rua da Assembleia',
      complemento: '',
      bairro: 'Centro',
      localidade: 'Rio de Janeiro',
      uf: 'RJ',
    });

    expect(results[1]).toEqual({
      status: 'found',
      address: {
        cep: '20040-020',
        street: 'Rua da Assembleia',
        neighborhood: 'Centro',
        city: 'Rio de Janeiro',
        state: 'RJ',
        complement: '',
      },
    });
  });

  it('times out after 5000ms and maps cleanly to unavailable', () => {
    vi.useFakeTimers();
    const results: ViaCepLookupResult[] = [];

    service.lookup('30130-001').subscribe((res) => results.push(res));
    const req = httpTesting.expectOne('https://viacep.com.br/ws/30130001/json/');
    expect(req.cancelled).toBe(false);

    vi.advanceTimersByTime(5000);

    expect(req.cancelled).toBe(true);
    expect(results).toEqual([{ status: 'unavailable' }]);
  });

  it('bypasses all HTTP interceptors and never attaches an Authorization header', () => {
    authStore.login({ email: 'ana@kitnets.com.br', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'secret-jwt-token',
      token_type: 'Bearer',
      expires_at: '2026-12-01T23:00:00Z',
      user: {
        id: 'u-1',
        organization_id: 'org-1',
        name: 'Ana Admin',
        email: 'ana@kitnets.com.br',
        role: 'ADMIN',
      },
    });

    interceptorSpy.mockClear();

    service.lookup('01310-100').subscribe();
    const req = httpTesting.expectOne('https://viacep.com.br/ws/01310100/json/');

    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.withCredentials).toBe(false);
    expect(interceptorSpy).not.toHaveBeenCalled();

    req.flush({
      cep: '01310-100',
      logradouro: 'Avenida Paulista',
      complemento: '',
      bairro: 'Bela Vista',
      localidade: 'São Paulo',
      uf: 'SP',
    });
  });
});
