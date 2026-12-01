import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthStore } from './auth.store';

export const authGuard: CanActivateFn = (_route, state) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);

  const buildLoginRedirect = () =>
    router.createUrlTree(['/login'], {
      queryParams: state.url && state.url !== '/' ? { returnUrl: state.url } : undefined,
    });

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
