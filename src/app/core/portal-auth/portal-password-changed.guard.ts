import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PortalAuthStore } from './portal-auth.store';

export const portalPasswordChangedGuard: CanActivateFn = () => {
  const portalAuthStore = inject(PortalAuthStore);
  const router = inject(Router);

  if (portalAuthStore.mustChangePassword()) {
    return router.createUrlTree(['/portal/change-password']);
  }

  return true;
};
