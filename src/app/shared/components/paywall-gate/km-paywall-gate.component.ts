import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PaidFeatureKey } from '../../../core/api/api-types';
import { AuthStore } from '../../../core/auth/auth.store';
import { SubscriptionStore } from '../../../core/subscription/subscription.store';

@Component({
  selector: 'km-paywall-gate',
  imports: [RouterLink, ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-paywall {
      position: relative;
      min-height: 22rem;
    }

    .km-paywall--compact {
      min-height: 14rem;
    }

    .km-paywall__content--locked {
      filter: blur(6px);
      pointer-events: none;
      user-select: none;
      opacity: 0.55;
      transition: filter 180ms ease;
    }

    .km-paywall__overlay {
      position: absolute;
      inset: 0;
      z-index: 20;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      padding: 2.5rem 1.25rem;
      background: color-mix(in srgb, var(--km-bg-canvas) 42%, transparent);
      backdrop-filter: blur(2px);
      border-radius: var(--km-radius-lg);
    }

    .km-paywall--compact .km-paywall__overlay {
      align-items: center;
      padding: 1.25rem;
    }

    .km-paywall__card {
      width: 100%;
      max-width: 30rem;
      background: var(--km-bg-surface);
      border: 1px solid var(--km-border-subtle);
      border-radius: var(--km-radius-lg);
      box-shadow: var(--km-shadow-lg, 0 18px 40px rgba(15, 23, 42, 0.16));
      padding: 1.75rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 0.85rem;
    }

    .km-paywall__badge {
      width: 3rem;
      height: 3rem;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--km-accent-bg);
      color: var(--km-accent-text);
      font-size: 1.25rem;
    }

    .km-paywall__title {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--km-text-primary);
    }

    .km-paywall__desc {
      margin: 0;
      font-size: 0.9rem;
      line-height: 1.5;
      color: var(--km-text-secondary);
    }

    .km-paywall__price-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.35rem 0.75rem;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      background: var(--km-pill-success-bg, #ecfdf5);
      color: var(--km-pill-success-text, #047857);
    }

    .km-paywall__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.75rem;
      margin-top: 0.35rem;
    }

    .km-paywall__admin-note {
      margin: 0;
      font-size: 0.82rem;
      color: var(--km-text-muted);
    }
  `,
  template: `
    <div class="km-paywall" [class.km-paywall--compact]="compact()">
      <div
        class="km-paywall__content"
        [class.km-paywall__content--locked]="isLocked()"
        [attr.aria-hidden]="isLocked() ? 'true' : null"
      >
        <ng-content />
      </div>

      @if (isLocked()) {
        <div class="km-paywall__overlay" role="region" aria-label="Recurso exclusivo para assinantes">
          <div class="km-paywall__card">
            <span class="km-paywall__badge" aria-hidden="true">
              <i class="pi pi-lock"></i>
            </span>

            <h3 class="km-paywall__title">{{ title() }}</h3>
            <p class="km-paywall__desc">{{ description() }}</p>

            <span class="km-paywall__price-pill">
              <i class="pi pi-sparkles" aria-hidden="true"></i>
              Planos a partir de R$ 39,90/mês · Cancele quando quiser
            </span>

            <div class="km-paywall__actions">
              @if (isAdmin()) {
                <p-button
                  label="Escolher plano e liberar agora"
                  icon="pi pi-arrow-right"
                  iconPos="right"
                  routerLink="/settings/plan"
                />
              } @else {
                <p class="km-paywall__admin-note">
                  Solicite ao administrador da organização que ative uma assinatura em
                  <strong>Configurações → Plano e Assinatura</strong>.
                </p>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class KmPaywallGateComponent {
  private readonly subscriptionStore = inject(SubscriptionStore);
  private readonly authStore = inject(AuthStore);

  readonly feature = input.required<PaidFeatureKey>();
  readonly title = input<string>('Recurso disponível nos planos pagos');
  readonly description = input<string>(
    'No período de teste gratuito de 14 dias você pode cadastrar 1 empreendimento e 1 unidade com contratos e cobranças. Assine um plano para liberar WhatsApp, equipe, assinaturas eletrônicas e mais empreendimentos e unidades.',
  );
  readonly forceLocked = input<boolean>(false);
  readonly compact = input<boolean>(false);

  protected readonly isAdmin = computed(() => this.authStore.hasRole('ADMIN'));
  protected readonly isLocked = computed(
    () => this.forceLocked() || this.subscriptionStore.isFeatureLocked(this.feature()),
  );
}
