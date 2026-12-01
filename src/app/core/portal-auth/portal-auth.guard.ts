import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { PortalAuthStore } from './portal-auth.store';

export const portalAuthGuard: CanActivateFn = (_route, state) => {
  const portalAuthStore = inject(PortalAuthStore);
  const router = inject(Router);

  const buildLoginRedirect = () =>
    router.createUrlTree(['/portal/login'], {
      queryParams:
        state.url && state.url !== '/portal' && state.url !== '/portal/login'
          ? { returnUrl: state.url }
          : undefined,
    });

  if (portalAuthStore.isAuthenticated()) {
    return true;
  }

  if (!portalAuthStore.initialized()) {
    return portalAuthStore
      .refreshSession()
      .pipe(map(() => (portalAuthStore.isAuthenticated() ? true : buildLoginRedirect())));
  }

  return buildLoginRedirect();
};
