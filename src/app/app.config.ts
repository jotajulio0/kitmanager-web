import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localePt from '@angular/common/locales/pt';
import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { TitleStrategy, provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthStore } from './core/auth/auth.store';
import { errorInterceptor } from './core/auth/error.interceptor';
import { portalAuthInterceptor } from './core/portal-auth/portal-auth.interceptor';
import { PortalAuthStore } from './core/portal-auth/portal-auth.store';
import { KitManagerTitleStrategy } from './core/routing/kitmanager-title.strategy';
import { KitManagerPreset } from './core/theme/kitmanager.preset';
import { PRIMENG_PT_BR } from './core/theme/primeng-pt-br';
import { ThemeStore } from './core/theme/theme.store';

registerLocaleData(localePt, 'pt-BR');

function isPortalPathname(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const path = window.location.pathname;
  return path === '/portal' || path.startsWith('/portal/');
}

function isPublicSignaturePathname(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const path = window.location.pathname;
  return (
    path === '/sign' ||
    path.startsWith('/sign/') ||
    path === '/verify' ||
    path.startsWith('/verify/')
  );
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: TitleStrategy, useClass: KitManagerTitleStrategy },
    provideHttpClient(withInterceptors([authInterceptor, portalAuthInterceptor, errorInterceptor])),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    MessageService,
    ConfirmationService,
    provideAppInitializer(() => {
      inject(ThemeStore).initialize();
      if (isPublicSignaturePathname()) {
        return;
      }
      if (isPortalPathname()) {
        return inject(PortalAuthStore).refreshSession();
      }
      return inject(AuthStore).refreshSession();
    }),
    providePrimeNG({
      theme: {
        preset: KitManagerPreset,
        options: {
          darkModeSelector: '.km-dark',
        },
      },
      ripple: false,
      translation: PRIMENG_PT_BR,
    }),
  ],
};
