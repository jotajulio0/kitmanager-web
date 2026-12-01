import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, timeout } from 'rxjs';
import { digitsOnly } from '../utils/document.util';

const VIACEP_BASE_URL = 'https://viacep.com.br/ws';
const VIACEP_TIMEOUT_MS = 5000;
const MAX_CACHE_ENTRIES = 100;

interface ViaCepApiResponse {
  cep?: string;
  logradouro?: string;
  complemento?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  erro?: boolean | string;
}

export interface ViaCepAddress {
  cep: string;
  street: string;
  neighborhood: string;
  city: string;
  state: string;
  complement: string;
}

export type ViaCepLookupResult =
  | { status: 'found'; address: ViaCepAddress }
  | { status: 'not_found' }
  | { status: 'invalid_format' }
  | { status: 'unavailable' };

@Injectable({ providedIn: 'root' })
export class ViaCepService {
  /**
   * Dedicated HttpClient built directly on HttpBackend so third-party ViaCEP
   * requests completely bypass auth.interceptor.ts and error.interceptor.ts.
   */
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly cache = new Map<string, ViaCepLookupResult>();

  lookup(cep: string): Observable<ViaCepLookupResult> {
    const digits = digitsOnly(cep);
    if (digits.length !== 8) {
      return of({ status: 'invalid_format' });
    }

    const cached = this.cache.get(digits);
    if (cached) {
      return of(cached);
    }

    return this.http.get<ViaCepApiResponse>(`${VIACEP_BASE_URL}/${digits}/json/`).pipe(
      timeout(VIACEP_TIMEOUT_MS),
      map((res): ViaCepLookupResult => {
        if (!res || typeof res !== 'object') {
          return { status: 'unavailable' };
        }

        if (res.erro === true || res.erro === 'true') {
          const notFound: ViaCepLookupResult = { status: 'not_found' };
          this.remember(digits, notFound);
          return notFound;
        }

        const city = res.localidade?.trim() ?? '';
        const state = res.uf?.trim().toUpperCase() ?? '';
        if (!city || !state) {
          const notFound: ViaCepLookupResult = { status: 'not_found' };
          this.remember(digits, notFound);
          return notFound;
        }

        const found: ViaCepLookupResult = {
          status: 'found',
          address: {
            cep: res.cep?.trim() || `${digits.slice(0, 5)}-${digits.slice(5)}`,
            street: res.logradouro?.trim() ?? '',
            neighborhood: res.bairro?.trim() ?? '',
            city,
            state,
            complement: res.complemento?.trim() ?? '',
          },
        };
        this.remember(digits, found);
        return found;
      }),
      catchError(() => of<ViaCepLookupResult>({ status: 'unavailable' }))
    );
  }

  private remember(digits: string, result: ViaCepLookupResult): void {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(digits, result);
  }
}
