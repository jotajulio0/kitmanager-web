import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { UserRole } from '../api/api-types';
import { sanitizeReturnUrl } from '../utils/payment-security.util';
import { AuthStore } from './auth.store';

export function roleGuard(allowedRoles: readonly UserRole[]): CanActivateFn {
  return (_route, state) => {
    const authStore = inject(AuthStore);
    const router = inject(Router);
    const messageService = inject(MessageService);

    if (!authStore.isAuthenticated()) {
      const returnUrl = sanitizeReturnUrl(state.url);
      return router.createUrlTree(['/login'], {
        queryParams: returnUrl ? { returnUrl } : undefined,
      });
    }

    if (authStore.hasRole(allowedRoles)) {
      return true;
    }

    messageService.add({
      severity: 'warn',
      summary: 'Acesso restrito',
      detail: 'Seu perfil não possui permissão para acessar esta seção.',
      life: 4500,
    });

    return router.createUrlTree(['/dashboard']);
  };
}
