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
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthStore } from './core/auth/auth.store';
import { errorInterceptor } from './core/auth/error.interceptor';
import { KitManagerPreset } from './core/theme/kitmanager.preset';
import { PRIMENG_PT_BR } from './core/theme/primeng-pt-br';

registerLocaleData(localePt, 'pt-BR');

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    MessageService,
    ConfirmationService,
    provideAppInitializer(() => inject(AuthStore).refreshSession()),
    providePrimeNG({
      theme: {
        preset: KitManagerPreset,
        options: {
          darkModeSelector: '.km-dark',
        },
      },
      ripple: true,
      translation: PRIMENG_PT_BR,
    }),
  ],
};
