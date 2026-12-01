import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface ApiRequestOptions {
  params?: HttpParams | Record<string, string | number | boolean | readonly (string | number | boolean)[]>;
  headers?: HttpHeaders | Record<string, string | string[]>;
  withCredentials?: boolean;
  idempotencyKey?: string;
  context?: HttpContext;
}

const API_BASE_PATH = '/api/v1';

@Injectable({ providedIn: 'root' })
export class ApiClientService {
  private readonly http = inject(HttpClient);

  get<T>(path: string, options?: ApiRequestOptions): Observable<T> {
    return this.http.get<T>(this.buildUrl(path), this.buildOptions(path, options));
  }

  post<T>(path: string, body: unknown = null, options?: ApiRequestOptions): Observable<T> {
    return this.http.post<T>(this.buildUrl(path), body, this.buildOptions(path, options));
  }

  put<T>(path: string, body: unknown = null, options?: ApiRequestOptions): Observable<T> {
    return this.http.put<T>(this.buildUrl(path), body, this.buildOptions(path, options));
  }

  patch<T>(path: string, body: unknown = null, options?: ApiRequestOptions): Observable<T> {
    return this.http.patch<T>(this.buildUrl(path), body, this.buildOptions(path, options));
  }

  delete<T>(path: string, options?: ApiRequestOptions): Observable<T> {
    return this.http.delete<T>(this.buildUrl(path), this.buildOptions(path, options));
  }

  getBlob(path: string, options?: ApiRequestOptions): Observable<Blob> {
    return this.http.get(this.buildUrl(path), {
      ...this.buildOptions(path, options),
      responseType: 'blob',
    });
  }

  private buildUrl(path: string): string {
    if (path.startsWith('/api/v1/') || path === '/api/v1' || path === '/healthz') {
      return path;
    }
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${API_BASE_PATH}${normalized}`;
  }

  private buildOptions(path: string, options?: ApiRequestOptions): {
    headers?: HttpHeaders;
    params?: ApiRequestOptions['params'];
    withCredentials?: boolean;
    context?: HttpContext;
  } {
    let headers =
      options?.headers instanceof HttpHeaders
        ? options.headers
        : new HttpHeaders(options?.headers ?? {});

    if (options?.idempotencyKey) {
      headers = headers.set('Idempotency-Key', options.idempotencyKey);
    }

    const isAuthRoute = this.isAuthEndpoint(path);
    const withCredentials = options?.withCredentials ?? isAuthRoute;

    return {
      headers,
      params: options?.params,
      withCredentials,
      context: options?.context,
    };
  }

  private isAuthEndpoint(path: string): boolean {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return (
      normalized.startsWith('/auth/') ||
      normalized.startsWith('/api/v1/auth/') ||
      normalized.startsWith('/portal/auth/') ||
      normalized.startsWith('/api/v1/portal/auth/')
    );
  }
}
