import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { catchError, finalize, forkJoin, of, throwError } from 'rxjs';
import {
  BillingType,
  PaymentGatewayConfigResponse,
  PaymentGatewayEnvironment,
  PaymentGatewayProvider,
  UpsertPaymentGatewayConfigRequest,
} from '../../core/api/api-types';
import { MappedPaymentError, mapPaymentError } from '../../core/api/payment-error.util';
import { isTrustedMercadoPagoAuthorizeUrl } from '../../core/utils/payment-security.util';
import { KmPaywallGateComponent } from '../../shared/components/paywall-gate/km-paywall-gate.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import {
  SettingsService,
  paymentProviderLabel,
  savePendingMercadoPagoPreferences,
} from './settings.service';

type MercadoPagoBillingType = 'PIX' | 'BOLETO';

@Component({
  selector: 'km-payment-gateway-settings',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    SelectModule,
    SelectButtonModule,
    SkeletonModule,
    ToggleSwitchModule,
    KmPaywallGateComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './payment-gateway-settings.component.html',
  styleUrl: './payment-gateway-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentGatewaySettingsComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly settingsService = inject(SettingsService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<MappedPaymentError | null>(null);
  protected readonly selectedProvider = signal<PaymentGatewayProvider>('MERCADO_PAGO');

  protected readonly mercadoPagoConfig = signal<PaymentGatewayConfigResponse | null>(null);
  protected readonly asaasConfig = signal<PaymentGatewayConfigResponse | null>(null);

  protected readonly connectingMercadoPago = signal(false);
  protected readonly savingMercadoPago = signal(false);
  protected readonly savingAsaas = signal(false);
  protected readonly rotatingAsaasSecret = signal(false);
  protected readonly disablingProvider = signal<PaymentGatewayProvider | null>(null);

  protected readonly mpError = signal<MappedPaymentError | null>(null);
  protected readonly asaasError = signal<MappedPaymentError | null>(null);

  /**
   * One-time Asaas webhook secret returned strictly when automatic provisioning
   * fails on create/update or rotation. Cleared immediately on dismiss or destroy.
   */
  protected readonly revealedWebhookSecret = signal<string | null>(null);

  protected readonly paymentProviderLabel = paymentProviderLabel;

  protected readonly environmentOptions: { label: string; value: PaymentGatewayEnvironment }[] = [
    { label: 'Sandbox (Testes)', value: 'SANDBOX' },
    { label: 'Produção', value: 'PRODUCTION' },
  ];

  protected readonly mercadoPagoBillingOptions: { label: string; value: MercadoPagoBillingType }[] =
    [
      { label: 'Pix (Recomendado)', value: 'PIX' },
      { label: 'Boleto Bancário', value: 'BOLETO' },
    ];

  protected readonly asaasBillingOptions: { label: string; value: BillingType }[] = [
    { label: 'Pix ou Boleto (Flexível)', value: 'UNDEFINED' },
    { label: 'Somente Pix', value: 'PIX' },
    { label: 'Somente Boleto Bancário', value: 'BOLETO' },
  ];

  protected readonly mpForm = this.fb.nonNullable.group({
    default_billing_type: ['PIX' as MercadoPagoBillingType, [Validators.required]],
    auto_issue_on_invoice_generation: [false],
  });

  protected readonly asaasForm = this.fb.nonNullable.group({
    environment: ['SANDBOX' as PaymentGatewayEnvironment, [Validators.required]],
    api_key: ['', [Validators.maxLength(512)]],
    default_billing_type: ['UNDEFINED' as BillingType, [Validators.required]],
    auto_issue_on_invoice_generation: [false],
    asaas_notifications_enabled: [false],
  });

  protected readonly activeConfig = computed<PaymentGatewayConfigResponse | null>(() => {
    const mp = this.mercadoPagoConfig();
    if (mp?.is_active) {
      return mp;
    }
    const asaas = this.asaasConfig();
    if (asaas?.is_active) {
      return asaas;
    }
    return null;
  });

  protected readonly isMercadoPagoConnected = computed(() =>
    Boolean(this.mercadoPagoConfig()?.oauth_connected),
  );

  ngOnInit(): void {
    this.loadConfigs();
  }

  ngOnDestroy(): void {
    // Ensure one-time webhook secret never lingers in memory after navigating away.
    this.revealedWebhookSecret.set(null);
  }

  protected selectProvider(provider: PaymentGatewayProvider): void {
    this.selectedProvider.set(provider);
    this.mpError.set(null);
    this.asaasError.set(null);
  }

  protected loadConfigs(preserveSelection = false): void {
    this.loading.set(true);
    this.loadError.set(null);

    const fetchProvider = (provider: PaymentGatewayProvider) =>
      this.settingsService.getPaymentGatewayConfig(provider).pipe(
        catchError((err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 404) {
            return of(null);
          }
          return throwError(() => err);
        }),
      );

    forkJoin({
      mercadoPago: fetchProvider('MERCADO_PAGO'),
      asaas: fetchProvider('ASAAS'),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ mercadoPago, asaas }) => {
          this.mercadoPagoConfig.set(mercadoPago);
          this.asaasConfig.set(asaas);

          if (mercadoPago) {
            this.patchMercadoPagoForm(mercadoPago);
          } else {
            this.mpForm.reset({
              default_billing_type: 'PIX',
              auto_issue_on_invoice_generation: false,
            });
          }

          if (asaas) {
            this.patchAsaasForm(asaas);
          } else {
            this.asaasForm.reset({
              environment: 'SANDBOX',
              api_key: '',
              default_billing_type: 'UNDEFINED',
              auto_issue_on_invoice_generation: false,
              asaas_notifications_enabled: false,
            });
          }

          if (!preserveSelection) {
            if (asaas?.is_active && !mercadoPago?.is_active) {
              this.selectedProvider.set('ASAAS');
            } else {
              this.selectedProvider.set('MERCADO_PAGO');
            }
          }
        },
        error: (err: unknown) => {
          this.loadError.set(mapPaymentError(err, 'settings'));
        },
      });
  }

  protected startMercadoPagoConnect(): void {
    if (this.connectingMercadoPago()) {
      return;
    }

    const asaasIsActive = Boolean(this.asaasConfig()?.is_active);
    const alreadyConnected = this.isMercadoPagoConnected();

    if (asaasIsActive && !alreadyConnected) {
      this.confirmationService.confirm({
        header: 'Trocar gateway de pagamento ativo',
        message:
          'Ao ativar o Mercado Pago, a integração ativa com o Asaas será desativada automaticamente. Cobranças já emitidas continuam sendo acompanhadas.',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Continuar para Mercado Pago',
        rejectLabel: 'Cancelar',
        accept: () => this.executeMercadoPagoOAuthRedirect(),
      });
      return;
    }

    this.executeMercadoPagoOAuthRedirect();
  }

  protected saveMercadoPagoPreferences(activate = false): void {
    const existing = this.mercadoPagoConfig();
    if (!existing || !existing.oauth_connected || this.savingMercadoPago()) {
      return;
    }

    const shouldActivate = activate || existing.is_active;
    const asaasIsActive = Boolean(this.asaasConfig()?.is_active);

    if (shouldActivate && !existing.is_active && asaasIsActive) {
      this.confirmationService.confirm({
        header: 'Trocar gateway de pagamento ativo',
        message:
          'Ao ativar o Mercado Pago, a integração ativa com o Asaas será desativada automaticamente. Cobranças já emitidas continuam sendo acompanhadas.',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Ativar Mercado Pago',
        rejectLabel: 'Cancelar',
        accept: () => this.executeSaveMercadoPago(existing, true),
      });
      return;
    }

    this.executeSaveMercadoPago(existing, shouldActivate);
  }

  protected onSubmitAsaas(): void {
    if (this.savingAsaas()) {
      return;
    }

    const raw = this.asaasForm.getRawValue();
    const existing = this.asaasConfig();
    const trimmedKey = raw.api_key.trim();

    if (!existing && trimmedKey.length < 10) {
      this.asaasError.set({
        status: 422,
        kind: 'api_key_required',
        title: 'Chave de API obrigatória',
        detail: 'Informe a chave de API do Asaas para concluir a configuração.',
        fieldErrors: [],
      });
      return;
    }

    const mpIsActive = Boolean(this.mercadoPagoConfig()?.is_active);
    if (mpIsActive) {
      this.confirmationService.confirm({
        header: 'Trocar gateway de pagamento ativo',
        message:
          'Ao ativar o Asaas, a integração ativa com o Mercado Pago será desativada automaticamente. Cobranças já emitidas continuam sendo acompanhadas.',
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Ativar Asaas',
        rejectLabel: 'Cancelar',
        accept: () => this.executeSaveAsaas(trimmedKey),
      });
      return;
    }

    this.executeSaveAsaas(trimmedKey);
  }

  protected confirmRotateAsaasSecret(isRetryAutoSetup = false): void {
    if (this.rotatingAsaasSecret()) {
      return;
    }

    this.confirmationService.confirm({
      header: isRetryAutoSetup
        ? 'Configurar webhook automaticamente'
        : 'Rotacionar segredo do webhook',
      message: isRetryAutoSetup
        ? 'O KitnetManager gerará um novo segredo e tentará configurar o webhook automaticamente na sua conta Asaas.'
        : 'Um novo segredo será gerado e sincronizado automaticamente no Asaas. Se a sincronização falhar, o novo segredo será exibido uma única vez para configuração manual.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: isRetryAutoSetup ? 'Configurar automaticamente' : 'Rotacionar agora',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: isRetryAutoSetup ? undefined : 'p-button-warning',
      accept: () => this.executeRotateAsaasSecret(),
    });
  }

  protected confirmDeactivate(provider: PaymentGatewayProvider): void {
    if (this.disablingProvider()) {
      return;
    }

    const providerName = paymentProviderLabel(provider);
    this.confirmationService.confirm({
      header: `Desativar ${providerName}`,
      message: `Deseja desativar a integração com o ${providerName}? O histórico de cobranças já emitidas será preservado.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Desativar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.executeDeactivate(provider),
    });
  }

  protected dismissRevealedSecret(): void {
    this.revealedWebhookSecret.set(null);
  }

  protected copyValue(value: string | null | undefined, label: string): void {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(value).then(() => {
      this.messageService.add({
        severity: 'success',
        summary: 'Copiado',
        detail: `${label} copiado para a área de transferência.`,
        life: 3000,
      });
    });
  }

  /**
   * Isolated redirect helper so unit tests can verify strict allowlist enforcement
   * without triggering jsdom navigation errors.
   */
  protected redirectToExternalUrl(url: string): void {
    if (typeof window !== 'undefined') {
      window.location.assign(url);
    }
  }

  private executeMercadoPagoOAuthRedirect(): void {
    const raw = this.mpForm.getRawValue();
    savePendingMercadoPagoPreferences({
      default_billing_type: raw.default_billing_type === 'BOLETO' ? 'BOLETO' : 'PIX',
      auto_issue_on_invoice_generation: Boolean(raw.auto_issue_on_invoice_generation),
    });

    this.connectingMercadoPago.set(true);
    this.mpError.set(null);

    this.settingsService
      .startMercadoPagoOAuth()
      .pipe(finalize(() => this.connectingMercadoPago.set(false)))
      .subscribe({
        next: (res) => {
          if (!isTrustedMercadoPagoAuthorizeUrl(res.authorize_url)) {
            this.mpError.set({
              status: 0,
              kind: 'generic',
              title: 'URL de autorização inválida',
              detail:
                'Não foi possível validar o endereço oficial de autorização do Mercado Pago. Tente novamente ou contate o suporte.',
              fieldErrors: [],
            });
            return;
          }

          this.redirectToExternalUrl(res.authorize_url);
        },
        error: (err: unknown) => {
          const mapped = mapPaymentError(err, 'oauth');
          this.mpError.set(mapped);
          this.messageService.add({
            severity: mapped.status === 429 ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  private executeSaveMercadoPago(existing: PaymentGatewayConfigResponse, isActive: boolean): void {
    const raw = this.mpForm.getRawValue();
    const billingType: MercadoPagoBillingType =
      raw.default_billing_type === 'BOLETO' ? 'BOLETO' : 'PIX';

    const payload: UpsertPaymentGatewayConfigRequest = {
      provider: 'MERCADO_PAGO',
      environment: existing.environment,
      default_billing_type: billingType,
      auto_issue_on_invoice_generation: raw.auto_issue_on_invoice_generation,
      is_active: isActive,
    };

    this.savingMercadoPago.set(true);
    this.mpError.set(null);

    this.settingsService
      .upsertPaymentGatewayConfig(payload)
      .pipe(finalize(() => this.savingMercadoPago.set(false)))
      .subscribe({
        next: (saved) => {
          this.mercadoPagoConfig.set(saved);
          this.patchMercadoPagoForm(saved);
          if (saved.is_active) {
            this.asaasConfig.update((curr) => (curr ? { ...curr, is_active: false } : null));
          }
          this.messageService.add({
            severity: 'success',
            summary: 'Mercado Pago atualizado',
            detail: saved.is_active
              ? 'Preferências salvas e Mercado Pago ativo como gateway principal.'
              : 'Preferências do Mercado Pago salvas.',
          });
        },
        error: (err: unknown) => {
          this.mpError.set(mapPaymentError(err, 'settings'));
        },
      });
  }

  private executeSaveAsaas(trimmedKey: string): void {
    const raw = this.asaasForm.getRawValue();
    const payload: UpsertPaymentGatewayConfigRequest = {
      provider: 'ASAAS',
      environment: raw.environment,
      default_billing_type: raw.default_billing_type,
      auto_issue_on_invoice_generation: raw.auto_issue_on_invoice_generation,
      asaas_notifications_enabled: raw.asaas_notifications_enabled,
      is_active: true,
    };

    if (trimmedKey.length > 0) {
      payload.api_key = trimmedKey;
    }

    this.savingAsaas.set(true);
    this.asaasError.set(null);

    this.settingsService
      .upsertPaymentGatewayConfig(payload)
      .pipe(finalize(() => this.savingAsaas.set(false)))
      .subscribe({
        next: (saved) => {
          this.asaasConfig.set(saved);
          this.patchAsaasForm(saved);
          if (saved.is_active) {
            this.mercadoPagoConfig.update((curr) => (curr ? { ...curr, is_active: false } : null));
          }

          if (!saved.webhook_auto_configured && saved.webhook_secret) {
            this.revealedWebhookSecret.set(saved.webhook_secret);
          } else if (saved.webhook_auto_configured) {
            this.revealedWebhookSecret.set(null);
          }

          this.messageService.add({
            severity: saved.webhook_auto_configured ? 'success' : 'warn',
            summary: 'Gateway Asaas salvo',
            detail: saved.webhook_auto_configured
              ? `Integração ativa em modo ${saved.environment === 'PRODUCTION' ? 'Produção' : 'Sandbox'} com webhook configurado automaticamente.`
              : 'Configuração salva, mas o webhook automático não pôde ser criado. Siga as instruções manuais abaixo.',
          });
        },
        error: (err: unknown) => {
          this.asaasError.set(mapPaymentError(err, 'settings'));
        },
      });
  }

  private executeRotateAsaasSecret(): void {
    this.rotatingAsaasSecret.set(true);
    this.asaasError.set(null);

    this.settingsService
      .rotateWebhookSecret()
      .pipe(finalize(() => this.rotatingAsaasSecret.set(false)))
      .subscribe({
        next: (res) => {
          this.asaasConfig.update((curr) =>
            curr
              ? {
                  ...curr,
                  webhook_url: res.webhook_url,
                  webhook_auto_configured: res.webhook_auto_configured,
                  updated_at: res.updated_at,
                }
              : curr,
          );

          if (res.webhook_auto_configured) {
            this.revealedWebhookSecret.set(null);
            this.messageService.add({
              severity: 'success',
              summary: 'Webhook sincronizado automaticamente',
              detail: 'O novo segredo do webhook foi atualizado automaticamente no Asaas.',
            });
          } else {
            this.revealedWebhookSecret.set(res.webhook_secret);
            this.messageService.add({
              severity: 'warn',
              summary: 'Configuração manual necessária',
              detail:
                'Não foi possível sincronizar automaticamente com o Asaas. Copie o segredo exibido abaixo e atualize no painel do Asaas.',
            });
          }
        },
        error: (err: unknown) => {
          const mapped = mapPaymentError(err, 'settings');
          this.asaasError.set(mapped);
          this.messageService.add({
            severity: mapped.status === 429 ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  private executeDeactivate(provider: PaymentGatewayProvider): void {
    this.disablingProvider.set(provider);
    this.settingsService
      .deactivatePaymentGatewayConfig(provider)
      .pipe(finalize(() => this.disablingProvider.set(null)))
      .subscribe({
        next: () => {
          if (provider === 'MERCADO_PAGO') {
            this.mercadoPagoConfig.update((curr) => (curr ? { ...curr, is_active: false } : null));
          } else {
            this.revealedWebhookSecret.set(null);
            this.asaasConfig.update((curr) => (curr ? { ...curr, is_active: false } : null));
          }

          this.messageService.add({
            severity: 'info',
            summary: `${paymentProviderLabel(provider)} desativado`,
            detail:
              'Nenhuma nova cobrança será enviada por este provedor. O histórico foi preservado.',
          });
        },
        error: (err: unknown) => {
          const mapped = mapPaymentError(err, 'settings');
          this.messageService.add({
            severity: 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  private patchMercadoPagoForm(cfg: PaymentGatewayConfigResponse): void {
    const billingType: MercadoPagoBillingType =
      cfg.default_billing_type === 'BOLETO' ? 'BOLETO' : 'PIX';
    this.mpForm.reset({
      default_billing_type: billingType,
      auto_issue_on_invoice_generation: cfg.auto_issue_on_invoice_generation,
    });
  }

  private patchAsaasForm(cfg: PaymentGatewayConfigResponse): void {
    this.asaasForm.reset({
      environment: cfg.environment,
      api_key: '',
      default_billing_type: cfg.default_billing_type,
      auto_issue_on_invoice_generation: cfg.auto_issue_on_invoice_generation,
      asaas_notifications_enabled: cfg.asaas_notifications_enabled,
    });
  }
}
