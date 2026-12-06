import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { sanitizeReturnUrl } from '../utils/payment-security.util';
import { AuthStore } from './auth.store';

export const authGuard: CanActivateFn = (_route, state) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);

  const buildLoginRedirect = () => {
    const returnUrl = sanitizeReturnUrl(state.url);
    return router.createUrlTree(['/login'], {
      queryParams: returnUrl ? { returnUrl } : undefined,
    });
  };

  if (authStore.isAuthenticated()) {
    return true;
  }

  if (!authStore.initialized()) {
    return authStore
      .refreshSession()
      .pipe(map(() => (authStore.isAuthenticated() ? true : buildLoginRedirect())));
  }

  return buildLoginRedirect();
};
