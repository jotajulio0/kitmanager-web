import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MessageService } from 'primeng/api';
import { catchError, throwError } from 'rxjs';
import { SKIP_ERROR_TOAST } from '../api/http-context.tokens';
import { parseProblemDetail } from '../api/problem-detail.util';
import { SubscriptionStore } from '../subscription/subscription.store';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const messageService = inject(MessageService);
  const subscriptionStore = inject(SubscriptionStore);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (req.context.get(SKIP_ERROR_TOAST)) {
        return throwError(() => error);
      }

      if (error instanceof HttpErrorResponse) {
        const problem = parseProblemDetail(error);
        if (problem.status === 402) {
          subscriptionStore.markPaywalled();
        }

        // Let forms display inline field validation errors (422), avoid noisy toasts
        // for silent 401 redirects, suppress forced password-change 403 redirects,
        // and let blurred paywall overlays handle 402 responses on GET reads cleanly.
        if (
          problem.status === 422 ||
          problem.status === 401 ||
          (problem.status === 402 && req.method === 'GET') ||
          (problem.status === 403 && problem.type?.includes('password-change-required'))
        ) {
          return throwError(() => error);
        }

        const isServerError = problem.status >= 500;
        const detail =
          isServerError && problem.requestId
            ? `${problem.detail} (ID: ${problem.requestId})`
            : problem.detail;

        messageService.add({
          severity: problem.status === 429 || problem.status === 402 ? 'warn' : 'error',
          summary: problem.title,
          detail,
          life: isServerError ? 8000 : 5000,
        });
      }

      return throwError(() => error);
    })
  );
};
