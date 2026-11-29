import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import {
  PaymentBillingType,
  PaymentEnvironment,
  PaymentGatewayConfigResponse,
  UpsertPaymentGatewayConfigRequest,
} from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { SettingsService } from './settings.service';

@Component({
  selector: 'km-payment-gateway-settings',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    SelectModule,
    SelectButtonModule,
    SkeletonModule,
    ToggleSwitchModule,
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
  protected readonly config = signal<PaymentGatewayConfigResponse | null>(null);
  protected readonly showOnboardingForm = signal(false);
  protected readonly saving = signal(false);
  protected readonly rotating = signal(false);
  protected readonly disabling = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  /**
   * One-time webhook secret returned strictly on creation or rotation.
   * Cleared immediately upon dismiss or component destruction.
   */
  protected readonly revealedWebhookSecret = signal<string | null>(null);

  protected readonly environmentOptions: { label: string; value: PaymentEnvironment }[] = [
    { label: 'Sandbox (Testes)', value: 'SANDBOX' },
    { label: 'Produção', value: 'PRODUCTION' },
  ];

  protected readonly billingTypeOptions: { label: string; value: PaymentBillingType }[] = [
    { label: 'Pix ou Boleto (Flexível)', value: 'UNDEFINED' },
    { label: 'Somente Pix', value: 'PIX' },
    { label: 'Somente Boleto Bancário', value: 'BOLETO' },
  ];

  protected readonly form = this.fb.nonNullable.group({
    environment: ['SANDBOX' as PaymentEnvironment, [Validators.required]],
    api_key: ['', [Validators.maxLength(512)]],
    default_billing_type: ['UNDEFINED' as PaymentBillingType, [Validators.required]],
    auto_issue_on_invoice_generation: [false],
    asaas_notifications_enabled: [false],
  });

  ngOnInit(): void {
    this.loadConfig();
  }

  ngOnDestroy(): void {
    // Ensure one-time secret never lingers in memory after navigating away.
    this.revealedWebhookSecret.set(null);
  }

  protected loadConfig(): void {
    this.loading.set(true);
    this.settingsService
      .getPaymentGatewayConfig()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (cfg) => {
          this.config.set(cfg);
          this.showOnboardingForm.set(true);
          this.patchFormFromConfig(cfg);
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          if (problem.status === 404) {
            this.config.set(null);
            this.showOnboardingForm.set(false);
          } else {
            this.serverError.set(problem);
          }
        },
      });
  }

  protected startOnboarding(): void {
    this.showOnboardingForm.set(true);
    this.serverError.set(null);
  }

  protected onSubmit(): void {
    const raw = this.form.getRawValue();
    const existing = this.config();
    const trimmedKey = raw.api_key.trim();

    if (!existing && trimmedKey.length < 10) {
      this.serverError.set({
        status: 422,
        title: 'Chave de API obrigatória',
        detail: 'Informe uma chave de API Asaas válida (mínimo 10 caracteres) para ativar a integração.',
        fieldErrors: [],
      });
      return;
    }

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

    this.saving.set(true);
    this.serverError.set(null);

    this.settingsService
      .upsertPaymentGatewayConfig(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.config.set(saved);
          this.patchFormFromConfig(saved);
          if (saved.webhook_secret) {
            this.revealedWebhookSecret.set(saved.webhook_secret);
          }
          this.messageService.add({
            severity: 'success',
            summary: 'Gateway Asaas salvo',
            detail: `Integração configurada em modo ${saved.environment === 'PRODUCTION' ? 'Produção' : 'Sandbox'}.`,
          });
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }

  protected confirmRotateSecret(): void {
    this.confirmationService.confirm({
      header: 'Rotacionar segredo do webhook',
      message:
        'Gerar um novo segredo invalidará imediatamente o segredo anterior no Asaas. Você precisará atualizar o token no painel do Asaas.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Rotacionar agora',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-warning',
      accept: () => {
        this.rotating.set(true);
        this.settingsService
          .rotateWebhookSecret()
          .pipe(finalize(() => this.rotating.set(false)))
          .subscribe({
            next: (res) => {
              this.revealedWebhookSecret.set(res.webhook_secret);
              this.messageService.add({
                severity: 'success',
                summary: 'Segredo rotacionado',
                detail: 'Copie o novo asaas-access-token abaixo e atualize no painel do Asaas.',
              });
            },
          });
      },
    });
  }

  protected confirmDeactivate(): void {
    this.confirmationService.confirm({
      header: 'Desativar integração Asaas',
      message:
        'Deseja desativar a integração com o Asaas? O histórico de cobranças já emitidas será preservado.',
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Desativar',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.disabling.set(true);
        this.settingsService
          .deactivatePaymentGatewayConfig()
          .pipe(finalize(() => this.disabling.set(false)))
          .subscribe({
            next: () => {
              this.revealedWebhookSecret.set(null);
              this.config.set(null);
              this.showOnboardingForm.set(false);
              this.messageService.add({
                severity: 'info',
                summary: 'Integração desativada',
                detail: 'Nenhuma nova cobrança automática será enviada ao Asaas.',
              });
            },
          });
      },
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

  private patchFormFromConfig(cfg: PaymentGatewayConfigResponse): void {
    this.form.reset({
      environment: cfg.environment,
      api_key: '',
      default_billing_type: cfg.default_billing_type,
      auto_issue_on_invoice_generation: cfg.auto_issue_on_invoice_generation,
      asaas_notifications_enabled: cfg.asaas_notifications_enabled,
    });
  }
}
