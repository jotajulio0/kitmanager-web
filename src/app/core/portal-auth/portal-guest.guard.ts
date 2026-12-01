import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { PortalAuthStore } from './portal-auth.store';

export const portalGuestGuard: CanActivateFn = () => {
  const portalAuthStore = inject(PortalAuthStore);
  const router = inject(Router);

  const resolveState = () => {
    if (!portalAuthStore.isAuthenticated()) {
      return true;
    }

    return router.createUrlTree([
      portalAuthStore.mustChangePassword() ? '/portal/change-password' : '/portal/home',
    ]);
  };

  if (!portalAuthStore.initialized()) {
    return portalAuthStore.refreshSession().pipe(map(() => resolveState()));
  }

  return resolveState();
};
