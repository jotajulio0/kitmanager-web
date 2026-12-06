import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { finalize } from 'rxjs';
import { MappedPaymentError, mapPaymentError } from '../../core/api/payment-error.util';
import { SettingsService, consumePendingMercadoPagoPreferences } from './settings.service';

const MIN_OAUTH_CODE_LENGTH = 4;
const MAX_OAUTH_CODE_LENGTH = 512;
const MIN_OAUTH_STATE_LENGTH = 16;
const MAX_OAUTH_STATE_LENGTH = 512;

@Component({
  selector: 'km-mercadopago-callback',
  imports: [ButtonModule, ProgressSpinnerModule],
  templateUrl: './mercadopago-callback.component.html',
  styleUrl: './mercadopago-callback.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MercadoPagoCallbackComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly settingsService = inject(SettingsService);
  private readonly messageService = inject(MessageService);

  protected readonly processing = signal(true);
  protected readonly callbackError = signal<MappedPaymentError | null>(null);

  /**
   * One-shot latch preventing duplicate POST /mercadopago/callback submissions.
   */
  private callbackHandled = false;

  ngOnInit(): void {
    this.handleCallback();
  }

  protected goBackToSettings(): void {
    void this.router.navigate(['/settings/payments'], { replaceUrl: true });
  }

  private handleCallback(): void {
    if (this.callbackHandled) {
      return;
    }
    this.callbackHandled = true;

    const params = this.route.snapshot.queryParamMap;
    const code = params.get('code')?.trim() ?? '';
    const state = params.get('state')?.trim() ?? '';
    const oauthError = params.get('error')?.trim() ?? '';

    // Immediately strip sensitive OAuth query params from the browser URL and history
    // before issuing any network request so `code`/`state` never linger or leak via Referer.
    const cleanPath =
      this.router.url.split(/[?#]/)[0] || '/settings/payment-gateway/mercadopago/callback';
    this.location.replaceState(cleanPath);

    const preferences = consumePendingMercadoPagoPreferences();

    if (oauthError) {
      this.processing.set(false);
      const isDenied = oauthError.toLowerCase() === 'access_denied';
      this.messageService.add({
        severity: isDenied ? 'info' : 'warn',
        summary: isDenied ? 'Conexão cancelada' : 'Autorização não concluída',
        detail: isDenied
          ? 'Conexão com o Mercado Pago cancelada.'
          : 'Não foi possível concluir a autorização no Mercado Pago. Tente novamente.',
      });
      void this.router.navigate(['/settings/payments'], { replaceUrl: true });
      return;
    }

    if (
      code.length < MIN_OAUTH_CODE_LENGTH ||
      code.length > MAX_OAUTH_CODE_LENGTH ||
      state.length < MIN_OAUTH_STATE_LENGTH ||
      state.length > MAX_OAUTH_STATE_LENGTH
    ) {
      this.processing.set(false);
      this.messageService.add({
        severity: 'error',
        summary: 'Retorno de autorização inválido',
        detail:
          'Os parâmetros de conexão do Mercado Pago estão ausentes ou inválidos. Tente conectar novamente.',
      });
      void this.router.navigate(['/settings/payments'], { replaceUrl: true });
      return;
    }

    this.processing.set(true);
    this.callbackError.set(null);

    this.settingsService
      .completeMercadoPagoOAuth({
        code,
        state,
        default_billing_type: preferences.default_billing_type,
        auto_issue_on_invoice_generation: preferences.auto_issue_on_invoice_generation,
      })
      .pipe(finalize(() => this.processing.set(false)))
      .subscribe({
        next: () => {
          this.messageService.add({
            severity: 'success',
            summary: 'Mercado Pago conectado',
            detail: 'Conta do Mercado Pago conectada com sucesso!',
          });
          void this.router.navigate(['/settings/payments'], { replaceUrl: true });
        },
        error: (err: unknown) => {
          const mapped = mapPaymentError(err, 'oauth');
          this.callbackError.set(mapped);
          this.messageService.add({
            severity: mapped.status === 429 ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }
}
