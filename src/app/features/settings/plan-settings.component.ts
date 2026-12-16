import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { finalize } from 'rxjs';
import {
  CheckoutSubscriptionRequest,
  SubscriptionPlanSpec,
} from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { AuthStore } from '../../core/auth/auth.store';
import { SubscriptionService } from '../../core/subscription/subscription.service';
import { SubscriptionStore } from '../../core/subscription/subscription.store';
import { digitsOnly, formatCpfCnpj, isValidCnpj, isValidCpf } from '../../core/utils/document.util';
import { sanitizeExternalHttpsUrl } from '../../core/utils/payment-security.util';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';

interface MercadoPagoSDKInstance {
  createCardToken(params: {
    cardNumber: string;
    cardholderName: string;
    cardExpirationMonth: string;
    cardExpirationYear: string;
    securityCode: string;
    identificationType: 'CPF' | 'CNPJ';
    identificationNumber: string;
  }): Promise<{ id?: string; message?: string }>;
}

interface MercadoPagoConstructor {
  new (publicKey: string, options?: { locale?: string }): MercadoPagoSDKInstance;
}

declare global {
  interface Window {
    MercadoPago?: MercadoPagoConstructor;
  }
}

let mpSdkLoadPromise: Promise<MercadoPagoConstructor> | null = null;

function loadMercadoPagoSdk(): Promise<MercadoPagoConstructor> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Navegador indisponível'));
  }
  if (window.MercadoPago) {
    return Promise.resolve(window.MercadoPago);
  }
  if (mpSdkLoadPromise) {
    return mpSdkLoadPromise;
  }
  mpSdkLoadPromise = new Promise<MercadoPagoConstructor>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.mercadopago.com/js/v2"]',
    );
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.MercadoPago) {
          resolve(window.MercadoPago);
        } else {
          reject(new Error('SDK do Mercado Pago não inicializou.'));
        }
      });
      existing.addEventListener('error', () =>
        reject(new Error('Não foi possível carregar o SDK seguro do Mercado Pago.')),
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://sdk.mercadopago.com/js/v2';
    script.async = true;
    script.onload = () => {
      if (window.MercadoPago) {
        resolve(window.MercadoPago);
      } else {
        reject(new Error('SDK do Mercado Pago não inicializou.'));
      }
    };
    script.onerror = () => {
      mpSdkLoadPromise = null;
      reject(new Error('Não foi possível carregar o SDK seguro do Mercado Pago.'));
    };
    document.head.appendChild(script);
  });
  return mpSdkLoadPromise;
}

@Component({
  selector: 'km-plan-settings',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    ProgressBarModule,
    SkeletonModule,
    KmStatusPillComponent,
    CentsToBrlPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-plan-stack {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .km-plan-summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .km-plan-summary__meta {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .km-plan-summary__title-row {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      flex-wrap: wrap;
    }

    .km-plan-summary__title {
      margin: 0;
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--km-text-primary);
    }

    .km-plan-summary__sub {
      margin: 0;
      font-size: 0.875rem;
      color: var(--km-text-secondary);
    }

    .km-usage-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem;
    }

    .km-usage-card {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 1rem 1.15rem;
    }

    .km-usage-card__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.84rem;
      color: var(--km-text-secondary);
    }

    .km-usage-card__value {
      font-weight: 700;
      color: var(--km-text-primary);
    }

    .km-plans-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 1.15rem;
      align-items: stretch;
    }

    .km-plan-card {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 1.15rem;
      padding: 1.4rem;
      border: 1px solid var(--km-border-subtle);
      border-radius: var(--km-radius-lg);
      background: var(--km-bg-surface);
    }

    .km-plan-card--popular {
      border-color: var(--km-accent-bg);
      box-shadow: 0 10px 30px rgba(37, 99, 235, 0.08);
    }

    .km-plan-card--current {
      border-color: #10b981;
    }

    .km-plan-card__badge {
      position: absolute;
      top: -0.7rem;
      right: 1rem;
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      background: var(--km-accent-bg);
      color: var(--km-accent-text);
    }

    .km-plan-card__name {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
      color: var(--km-text-primary);
    }

    .km-plan-card__desc {
      margin: 0.3rem 0 0;
      font-size: 0.82rem;
      color: var(--km-text-secondary);
      line-height: 1.4;
    }

    .km-plan-card__price {
      display: flex;
      align-items: baseline;
      gap: 0.25rem;
      margin-top: 0.75rem;
    }

    .km-plan-card__amount {
      font-size: 1.65rem;
      font-weight: 800;
      color: var(--km-text-primary);
      letter-spacing: -0.02em;
    }

    .km-plan-card__cycle {
      font-size: 0.82rem;
      color: var(--km-text-muted);
    }

    .km-plan-card__features {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      font-size: 0.84rem;
      color: var(--km-text-secondary);
    }

    .km-plan-card__features li {
      display: flex;
      align-items: flex-start;
      gap: 0.45rem;
      line-height: 1.35;
    }

    .km-plan-card__features i {
      color: #10b981;
      margin-top: 0.15rem;
      flex-shrink: 0;
    }

    .km-checkout-form {
      display: flex;
      flex-direction: column;
      gap: 0.95rem;
    }

    .km-checkout-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.85rem;
    }

    .km-checkout-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.85rem 1rem;
      border-radius: var(--km-radius-md);
      background: var(--km-bg-subtle);
      border: 1px solid var(--km-border-subtle);
      font-size: 0.88rem;
    }

    .km-checkout-security {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.78rem;
      color: var(--km-text-muted);
    }

    .km-field {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .km-field__label {
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--km-text-primary);
    }

    .km-field__error {
      font-size: 0.76rem;
      color: #dc2626;
    }

    .km-inline-error {
      padding: 0.75rem 0.9rem;
      border-radius: var(--km-radius-md);
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      font-size: 0.84rem;
      margin-bottom: 0.85rem;
    }

    .km-dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.65rem;
      margin-top: 0.5rem;
    }

    .km-full {
      width: 100%;
    }
  `,
  template: `
    @if (loading() && !status()) {
      <div class="km-card">
        <p-skeleton width="45%" height="1.5rem" />
        <p-skeleton width="100%" height="8rem" styleClass="mt-3" />
      </div>
    } @else if (status(); as sub) {
      <div class="km-plan-stack">
        <!-- Current Subscription Summary -->
        <section class="km-card km-plan-summary">
          <div class="km-plan-summary__meta">
            <div class="km-plan-summary__title-row">
              <h2 class="km-plan-summary__title">{{ currentPlanLabel() }}</h2>
              <km-status-pill [status]="sub.status" />
            </div>
            <p class="km-plan-summary__sub">
              @if (sub.is_paid_active) {
                Assinatura recorrente ativa via Mercado Pago
                @if (sub.current_period_end) {
                  · Próxima renovação em {{ sub.current_period_end | date: 'dd/MM/yyyy' }}
                }
              } @else if (sub.trial_expired) {
                Seu período gratuito de 14 dias encerrou. Escolha um plano abaixo para liberar toda a plataforma.
              } @else {
                Período de teste gratuito de 14 dias · restam
                <strong>{{ sub.trial_days_remaining }}</strong>
                {{ sub.trial_days_remaining === 1 ? 'dia' : 'dias' }} (1 empreendimento, 1 unidade, contratos e faturas liberados).
              }
            </p>
          </div>

          @if (sub.is_paid_active) {
            <p-button
              type="button"
              severity="danger"
              [outlined]="true"
              size="small"
              icon="pi pi-times-circle"
              label="Cancelar assinatura"
              [loading]="canceling()"
              (onClick)="confirmCancel()"
            />
          }
        </section>

        <!-- Usage Meters -->
        <section class="km-usage-grid" aria-label="Consumo do plano">
          <div class="km-card km-usage-card">
            <div class="km-usage-card__head">
              <span>Empreendimentos cadastrados</span>
              <span class="km-usage-card__value km-numeric">
                {{ sub.usage.properties_used }} /
                {{ sub.usage.max_properties === null || sub.usage.max_properties === undefined ? 'Ilimitado' : sub.usage.max_properties }}
              </span>
            </div>
            <p-progressbar
              [value]="propertiesPercent()"
              [showValue]="false"
              [style]="{ height: '6px' }"
            />
          </div>

          <div class="km-card km-usage-card">
            <div class="km-usage-card__head">
              <span>Unidades ativas</span>
              <span class="km-usage-card__value km-numeric">
                {{ sub.usage.units_used }} / {{ sub.usage.max_units }}
              </span>
            </div>
            <p-progressbar
              [value]="unitsPercent()"
              [showValue]="false"
              [style]="{ height: '6px' }"
            />
          </div>

          <div class="km-card km-usage-card">
            <div class="km-usage-card__head">
              <span>Mensagens WhatsApp (mês)</span>
              <span class="km-usage-card__value km-numeric">
                {{ sub.usage.whatsapp_used_month }} / {{ sub.usage.monthly_whatsapp_quota }}
              </span>
            </div>
            <p-progressbar
              [value]="whatsappPercent()"
              [showValue]="false"
              [style]="{ height: '6px' }"
            />
          </div>

          <div class="km-card km-usage-card">
            <div class="km-usage-card__head">
              <span>Assinaturas eletrônicas (mês)</span>
              <span class="km-usage-card__value km-numeric">
                {{ sub.usage.signatures_used_month }} / {{ sub.usage.monthly_signature_quota }}
              </span>
            </div>
            <p-progressbar
              [value]="signaturesPercent()"
              [showValue]="false"
              [style]="{ height: '6px' }"
            />
          </div>
        </section>

        <!-- 4 Plan Cards -->
        <section class="km-plans-grid" aria-label="Planos disponíveis">
          @for (plan of sub.plans; track plan.code) {
            <article
              class="km-plan-card"
              [class.km-plan-card--popular]="plan.is_popular"
              [class.km-plan-card--current]="sub.is_paid_active && sub.plan_code === plan.code"
            >
              @if (plan.is_popular) {
                <span class="km-plan-card__badge">Plano popular</span>
              }

              <div>
                <h3 class="km-plan-card__name">{{ plan.name }}</h3>
                @if (plan.description) {
                  <p class="km-plan-card__desc">{{ plan.description }}</p>
                }

                <div class="km-plan-card__price">
                  @if (plan.contact_only) {
                    <span class="km-plan-card__amount">Sob consulta</span>
                  } @else {
                    <span class="km-plan-card__amount km-numeric">
                      {{ plan.price_cents | centsToBrl }}
                    </span>
                    <span class="km-plan-card__cycle">/mês</span>
                  }
                </div>
              </div>

              <ul class="km-plan-card__features">
                @for (feat of plan.features; track feat) {
                  <li>
                    <i class="pi pi-check-circle" aria-hidden="true"></i>
                    <span>{{ feat }}</span>
                  </li>
                }
              </ul>

              <div>
                @if (plan.contact_only) {
                  <p-button
                    type="button"
                    severity="secondary"
                    [outlined]="true"
                    icon="pi pi-comments"
                    label="Entrar em contato"
                    [fluid]="true"
                    (onClick)="openEnterpriseContact()"
                  />
                } @else if (sub.is_paid_active && sub.plan_code === plan.code) {
                  <p-button
                    type="button"
                    severity="success"
                    [outlined]="true"
                    icon="pi pi-check"
                    label="Plano atual"
                    [disabled]="true"
                    [fluid]="true"
                  />
                } @else {
                  <p-button
                    type="button"
                    [severity]="plan.is_popular ? 'primary' : 'secondary'"
                    icon="pi pi-credit-card"
                    [label]="sub.is_paid_active ? 'Trocar para este plano' : 'Assinar agora'"
                    [fluid]="true"
                    (onClick)="openCheckout(plan)"
                  />
                }
              </div>
            </article>
          }
        </section>
      </div>
    }

    <!-- Custom In-App Mercado Pago Recurring Checkout Dialog -->
    <p-dialog
      [visible]="checkoutVisible()"
      (visibleChange)="onCheckoutVisibleChange($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      header="Checkout Seguro · Assinatura Mensal"
      [style]="{ width: '520px', maxWidth: '95vw' }"
    >
      @if (selectedPlan(); as plan) {
        <div class="km-checkout-summary">
          <div>
            <strong>{{ plan.name }}</strong>
            <div style="font-size: 0.78rem; color: var(--km-text-muted)">
              Até {{ plan.max_properties }} empreendimentos · Até {{ plan.max_units }} unidades · {{ plan.monthly_whatsapp_quota }} WhatsApp/mês · {{ plan.monthly_signature_quota }} assinaturas/mês
            </div>
          </div>
          <strong class="km-numeric" style="font-size: 1.1rem">
            {{ plan.price_cents | centsToBrl }}/mês
          </strong>
        </div>

        @if (!status()?.checkout_enabled) {
          <div class="km-inline-error" role="status" style="margin-top: 0.9rem">
            <strong>Gateway de assinaturas não configurado neste ambiente.</strong>
            Configure as variáveis <code>SUBSCRIPTION_MP_ACCESS_TOKEN</code>,
            <code>SUBSCRIPTION_MP_PUBLIC_KEY</code> e
            <code>SUBSCRIPTION_MP_WEBHOOK_SECRET</code> na API para processar cartões reais no Mercado Pago.
          </div>
        }

        @if (checkoutError(); as err) {
          <div class="km-inline-error" role="alert" style="margin-top: 0.9rem">
            <strong>{{ err.title }}</strong> — {{ err.detail }}
          </div>
        }

        <form
          class="km-checkout-form"
          style="margin-top: 1rem"
          [formGroup]="checkoutForm"
          (ngSubmit)="submitCheckout()"
          novalidate
        >
          <div class="km-field">
            <label class="km-field__label" for="mp-card-number">Número do cartão de crédito *</label>
            <input
              id="mp-card-number"
              pInputText
              type="text"
              inputmode="numeric"
              autocomplete="cc-number"
              class="km-full km-numeric"
              placeholder="0000 0000 0000 0000"
              maxlength="19"
              formControlName="cardNumber"
              (input)="onCardNumberInput($event)"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="mp-card-holder">Nome impresso no cartão *</label>
            <input
              id="mp-card-holder"
              pInputText
              type="text"
              autocomplete="cc-name"
              class="km-full"
              placeholder="Como aparece no cartão"
              formControlName="cardholderName"
            />
          </div>

          <div class="km-checkout-grid">
            <div class="km-field">
              <label class="km-field__label" for="mp-exp">Validade (MM/AA) *</label>
              <input
                id="mp-exp"
                pInputText
                type="text"
                inputmode="numeric"
                autocomplete="cc-exp"
                class="km-full km-numeric"
                placeholder="12/29"
                maxlength="5"
                formControlName="expiration"
                (input)="onExpirationInput($event)"
              />
            </div>
            <div class="km-field">
              <label class="km-field__label" for="mp-cvv">CVV *</label>
              <input
                id="mp-cvv"
                pInputText
                type="password"
                inputmode="numeric"
                autocomplete="cc-csc"
                class="km-full km-numeric"
                placeholder="123"
                maxlength="4"
                formControlName="securityCode"
                (input)="onSecurityCodeInput($event)"
              />
            </div>
          </div>

          <div class="km-checkout-grid">
            <div class="km-field">
              <label class="km-field__label" for="mp-doc">CPF ou CNPJ do titular *</label>
              <input
                id="mp-doc"
                pInputText
                type="text"
                inputmode="numeric"
                class="km-full km-numeric"
                placeholder="000.000.000-00"
                maxlength="18"
                formControlName="payerDocument"
                (input)="onPayerDocumentInput($event)"
              />
            </div>
            <div class="km-field">
              <label class="km-field__label" for="mp-email">E-mail para cobrança *</label>
              <input
                id="mp-email"
                pInputText
                type="email"
                class="km-full"
                [placeholder]="isSandboxCheckout() ? 'test_user_...@testuser.com' : 'voce@empresa.com.br'"
                formControlName="payerEmail"
              />
              @if (isSandboxCheckout()) {
                <small style="font-size: 0.72rem; color: var(--km-text-muted); line-height: 1.3">
                  Modo Sandbox: use o e-mail de uma Conta de Teste compradora (<code>@testuser.com</code>).
                </small>
              }
            </div>
          </div>

          <div class="km-checkout-security">
            <i class="pi pi-shield" aria-hidden="true"></i>
            <span>
              Os dados do cartão são tokenizados diretamente pelo Mercado Pago no navegador e nunca trafegam pelo nosso servidor.
            </span>
          </div>

          <div class="km-dialog-actions">
            <p-button
              type="button"
              severity="secondary"
              [text]="true"
              label="Cancelar"
              [disabled]="submitting()"
              (onClick)="onCheckoutVisibleChange(false)"
            />
            <p-button
              type="submit"
              icon="pi pi-lock"
              label="Confirmar assinatura"
              [loading]="submitting()"
              [disabled]="submitting() || !status()?.checkout_enabled"
            />
          </div>
        </form>
      }
    </p-dialog>
  `,
})
export class PlanSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authStore = inject(AuthStore);
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly subscriptionStore = inject(SubscriptionStore);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  protected readonly status = this.subscriptionStore.status;
  protected readonly loading = this.subscriptionStore.loading;

  protected readonly checkoutVisible = signal(false);
  protected readonly selectedPlan = signal<SubscriptionPlanSpec | null>(null);
  protected readonly submitting = signal(false);
  protected readonly canceling = signal(false);
  protected readonly checkoutError = signal<ParsedProblemDetail | null>(null);

  protected readonly checkoutForm = this.fb.nonNullable.group({
    cardNumber: ['', [Validators.required, Validators.minLength(13)]],
    cardholderName: ['', [Validators.required, Validators.minLength(3)]],
    expiration: ['', [Validators.required, Validators.pattern(/^\d{2}\/\d{2}$/)]],
    securityCode: ['', [Validators.required, Validators.pattern(/^\d{3,4}$/)]],
    payerDocument: ['', [Validators.required, Validators.minLength(11)]],
    payerEmail: ['', [Validators.required, Validators.email]],
  });

  protected readonly currentPlanLabel = computed(() => {
    const sub = this.status();
    if (!sub) {
      return 'Carregando plano...';
    }
    if (sub.plan_code === 'TRIAL') {
      return 'Teste Gratuito (14 dias)';
    }
    const found = sub.plans.find((p) => p.code === sub.plan_code);
    return found ? found.name : sub.plan_code;
  });

  protected readonly isSandboxCheckout = computed(() =>
    (this.status()?.checkout_public_key ?? '').trim().toUpperCase().startsWith('TEST-'),
  );

  protected readonly propertiesPercent = computed(() => {
    const u = this.status()?.usage;
    if (!u || !u.max_properties) {
      return u && u.properties_used > 0 ? 15 : 0;
    }
    return Math.min(100, Math.round((u.properties_used / u.max_properties) * 100));
  });

  protected readonly unitsPercent = computed(() => {
    const u = this.status()?.usage;
    if (!u || !u.max_units) {
      return 0;
    }
    return Math.min(100, Math.round((u.units_used / u.max_units) * 100));
  });

  protected readonly whatsappPercent = computed(() => {
    const u = this.status()?.usage;
    if (!u || !u.monthly_whatsapp_quota) {
      return 0;
    }
    return Math.min(100, Math.round((u.whatsapp_used_month / u.monthly_whatsapp_quota) * 100));
  });

  protected readonly signaturesPercent = computed(() => {
    const u = this.status()?.usage;
    if (!u || !u.monthly_signature_quota) {
      return 0;
    }
    return Math.min(100, Math.round((u.signatures_used_month / u.monthly_signature_quota) * 100));
  });

  ngOnInit(): void {
    this.subscriptionStore.refresh(false).subscribe();
  }

  protected openCheckout(plan: SubscriptionPlanSpec): void {
    if (plan.contact_only) {
      this.openEnterpriseContact();
      return;
    }
    this.selectedPlan.set(plan);
    this.checkoutError.set(null);
    this.checkoutForm.reset({
      cardNumber: '',
      cardholderName: this.authStore.user()?.name ?? '',
      expiration: '',
      securityCode: '',
      payerDocument: '',
      payerEmail: this.authStore.user()?.email ?? '',
    });
    this.checkoutVisible.set(true);
  }

  protected onCheckoutVisibleChange(visible: boolean): void {
    this.checkoutVisible.set(visible);
    if (!visible) {
      this.checkoutForm.patchValue({ cardNumber: '', securityCode: '' });
    }
  }

  protected onCardNumberInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = digitsOnly(input.value).slice(0, 16);
    const formatted = digits.replace(/(\d{4})(?=\d)/g, '$1 ');
    if (input.value !== formatted) {
      input.value = formatted;
    }
    this.checkoutForm.controls.cardNumber.setValue(formatted, { emitEvent: false });
  }

  protected onExpirationInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = digitsOnly(input.value).slice(0, 4);
    const formatted = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    if (input.value !== formatted) {
      input.value = formatted;
    }
    this.checkoutForm.controls.expiration.setValue(formatted, { emitEvent: false });
  }

  protected onSecurityCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = digitsOnly(input.value).slice(0, 4);
    if (input.value !== digits) {
      input.value = digits;
    }
    this.checkoutForm.controls.securityCode.setValue(digits, { emitEvent: false });
  }

  protected onPayerDocumentInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const formatted = formatCpfCnpj(input.value);
    if (input.value !== formatted) {
      input.value = formatted;
    }
    this.checkoutForm.controls.payerDocument.setValue(formatted, { emitEvent: false });
  }

  protected openEnterpriseContact(): void {
    const raw = this.status()?.enterprise_contact_url ?? '';
    const safeUrl = sanitizeExternalHttpsUrl(raw);
    if (safeUrl) {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    window.open(
      'mailto:comercial@kitmanager.com.br?subject=Plano%20Imobili%C3%A1rias%20Maiores%20KitManager',
      '_blank',
      'noopener,noreferrer',
    );
  }

  protected async submitCheckout(): Promise<void> {
    const plan = this.selectedPlan();
    const sub = this.status();
    if (!plan || !sub) {
      return;
    }
    if (this.checkoutForm.invalid) {
      this.checkoutForm.markAllAsTouched();
      this.checkoutError.set({
        status: 422,
        title: 'Dados do cartão incompletos',
        detail: 'Preencha todos os campos do cartão (validade no formato MM/AA, CVV e CPF/CNPJ válido).',
        fieldErrors: [],
      });
      return;
    }

    const raw = this.checkoutForm.getRawValue();
    const cleanCardNumber = digitsOnly(raw.cardNumber);
    if (cleanCardNumber.length < 13 || cleanCardNumber.length > 16) {
      this.checkoutError.set({
        status: 422,
        title: 'Número do cartão inválido',
        detail: 'Informe um número de cartão de crédito válido (13 a 16 dígitos).',
        fieldErrors: [],
      });
      return;
    }

    const cleanDoc = digitsOnly(raw.payerDocument);
    const docType: 'CPF' | 'CNPJ' = cleanDoc.length === 14 ? 'CNPJ' : 'CPF';
    const docValid = docType === 'CNPJ' ? isValidCnpj(cleanDoc) : isValidCpf(cleanDoc);
    if (!docValid) {
      this.checkoutError.set({
        status: 422,
        title: 'Documento inválido',
        detail: `Informe um ${docType} válido para o titular do cartão.`,
        fieldErrors: [],
      });
      return;
    }

    const publicKey = (sub.checkout_public_key ?? '').trim();
    if (!publicKey) {
      this.checkoutError.set({
        status: 503,
        title: 'Checkout indisponível',
        detail: 'A chave pública do Mercado Pago não está configurada no servidor.',
        fieldErrors: [],
      });
      return;
    }

    const [expMonth, expYearShort] = raw.expiration.split('/');
    const expYear = `20${expYearShort}`;

    this.submitting.set(true);
    this.checkoutError.set(null);

    try {
      const MercadoPagoCtor = await loadMercadoPagoSdk();
      const mp = new MercadoPagoCtor(publicKey, { locale: 'pt-BR' });
      const tokenRes = await mp.createCardToken({
        cardNumber: cleanCardNumber,
        cardholderName: raw.cardholderName.trim(),
        cardExpirationMonth: expMonth,
        cardExpirationYear: expYear,
        securityCode: digitsOnly(raw.securityCode),
        identificationType: docType,
        identificationNumber: cleanDoc,
      });

      if (!tokenRes?.id) {
        throw new Error(tokenRes?.message || 'Não foi possível validar os dados do cartão.');
      }

      const payload: CheckoutSubscriptionRequest = {
        plan_code: plan.code as CheckoutSubscriptionRequest['plan_code'],
        card_token_id: tokenRes.id,
        payer_email: raw.payerEmail.trim().toLowerCase(),
        payer_document: cleanDoc,
      };

      this.subscriptionService
        .checkout(payload)
        .pipe(finalize(() => this.submitting.set(false)))
        .subscribe({
          next: (updated) => {
            this.subscriptionStore.applyUpdatedStatus(updated);
            this.onCheckoutVisibleChange(false);
            this.messageService.add({
              severity: 'success',
              summary: 'Assinatura ativada',
              detail: `${plan.name} ativado com sucesso! Todos os recursos foram liberados.`,
            });
          },
          error: (err: unknown) => {
            const parsed = parseProblemDetail(err);
            if (parsed.status === 402) {
              this.checkoutError.set({
                ...parsed,
                title: 'Pagamento não autorizado',
              });
              return;
            }
            this.checkoutError.set(parsed);
          },
        });
    } catch (err: unknown) {
      this.submitting.set(false);
      const message =
        err instanceof Error
          ? err.message
          : 'Não foi possível tokenizar o cartão no Mercado Pago. Confira os dados e tente novamente.';
      this.checkoutError.set({
        status: 422,
        title: 'Erro ao validar cartão',
        detail: message,
        fieldErrors: [],
      });
    }
  }

  protected confirmCancel(): void {
    this.confirmationService.confirm({
      header: 'Cancelar assinatura?',
      message:
        'Ao cancelar, a recorrência no Mercado Pago será encerrada e os recursos exclusivos de planos pagos (WhatsApp, assinaturas eletrônicas, equipe e unidades adicionais) voltarão a ser bloqueados.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Sim, cancelar assinatura',
      rejectLabel: 'Manter plano',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.canceling.set(true);
        this.subscriptionService
          .cancel()
          .pipe(finalize(() => this.canceling.set(false)))
          .subscribe({
            next: (updated) => {
              this.subscriptionStore.applyUpdatedStatus(updated);
              this.messageService.add({
                severity: 'info',
                summary: 'Assinatura cancelada',
                detail: 'A cobrança recorrente foi encerrada no Mercado Pago.',
              });
            },
          });
      },
    });
  }
}
