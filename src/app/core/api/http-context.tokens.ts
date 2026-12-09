import { HttpContextToken } from '@angular/common/http';

/**
 * Prevents `errorInterceptor` from showing a global Toast when the caller
 * handles the error inline (e.g., login/register forms or silent boot refresh).
 */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

/**
 * Instructs both `authInterceptor` and `portalAuthInterceptor` to skip
 * Authorization header injection, refresh-token flows, and login redirects.
 * Used for unauthenticated public endpoints (e.g. public signature links and
 * public document verification).
 */
export const SKIP_AUTH_INTERCEPTOR = new HttpContextToken<boolean>(() => false);

/**
 * Internal marker set by `authInterceptor` on retried requests after a token
 * refresh so a second 401 cannot trigger an infinite refresh loop.
 */
export const IS_AUTH_RETRY = new HttpContextToken<boolean>(() => false);

/**
 * Internal marker set by `portalAuthInterceptor` on retried portal requests
 * after a portal refresh so a second 401 cannot trigger an infinite loop.
 */
export const IS_PORTAL_AUTH_RETRY = new HttpContextToken<boolean>(() => false);
