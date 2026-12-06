import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import { TenantRequest, TenantResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import {
  cpfValidator,
  digitsOnly,
  formatCpfCnpj,
  formatPhoneBr,
} from '../../core/utils/document.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../shared/directives/brl-money-input.directive';
import { TenantsService } from './tenants.service';

@Component({
  selector: 'km-tenant-form-dialog',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    ToggleSwitchModule,
    KmBrlMoneyInputDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-dialog-form {
      display: flex;
      flex-direction: column;
      gap: 1rem;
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
    .km-field__hint {
      font-size: 0.75rem;
      color: var(--km-text-muted);
      line-height: 1.4;
    }
    .km-field__error {
      font-size: 0.75rem;
      color: var(--km-status-danger-text);
    }
    .km-warning-callout {
      padding: 0.75rem 0.875rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-status-warning-border);
      background: var(--km-status-warning-bg);
      color: var(--km-status-warning-text);
      font-size: 0.8125rem;
      line-height: 1.45;
      margin-bottom: 0.75rem;
    }
    .km-inline-error {
      padding: 0.75rem 0.875rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-status-danger-border);
      background: var(--km-status-danger-bg);
      color: var(--km-status-danger-text);
      font-size: 0.8125rem;
    }
    .km-full {
      width: 100%;
    }
    .km-toggle-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.75rem 0.875rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-border-subtle);
      background: var(--km-bg-canvas);
      cursor: pointer;
    }
    .km-toggle-box__copy {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      font-size: 0.8125rem;
    }
    .km-toggle-box__hint {
      font-size: 0.75rem;
      color: var(--km-text-muted);
    }
  `,
  template: `
    <p-dialog
      [visible]="visible()"
      (visibleChange)="visibleChange.emit($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [header]="dialogTitle()"
      [style]="{ width: '620px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
        </div>
      }

      @if (isLegacyMissingEmail()) {
        <div class="km-warning-callout" role="status">
          <strong>E-mail obrigatório pendente:</strong> este inquilino ainda não possui um e-mail
          cadastrado. Informe um e-mail válido para permitir cobranças Pix/Boleto via Mercado Pago e
          acesso ao Portal do Inquilino.
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-field">
          <label class="km-field__label" for="tenant-name">Nome completo *</label>
          <input
            id="tenant-name"
            pInputText
            type="text"
            class="km-full"
            placeholder="Nome completo do inquilino"
            formControlName="full_name"
          />
          @if (isInvalid('full_name')) {
            <small class="km-field__error">Informe entre 2 e 150 caracteres.</small>
          }
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="tenant-cpf">CPF *</label>
            <input
              id="tenant-cpf"
              pInputText
              type="text"
              inputmode="numeric"
              maxlength="14"
              class="km-full km-numeric"
              placeholder="000.000.000-00"
              formControlName="cpf"
              (blur)="formatCpfField()"
            />
            @if (isInvalid('cpf')) {
              <small class="km-field__error">Informe um CPF válido.</small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="tenant-rg">RG</label>
            <input
              id="tenant-rg"
              pInputText
              type="text"
              class="km-full"
              placeholder="Opcional"
              formControlName="rg"
            />
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="tenant-phone">Telefone / WhatsApp *</label>
            <input
              id="tenant-phone"
              pInputText
              type="tel"
              class="km-full km-numeric"
              placeholder="(11) 99999-9999"
              formControlName="phone"
              (blur)="formatPhoneField('phone')"
            />
            @if (isInvalid('phone')) {
              <small class="km-field__error">Informe um telefone válido.</small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="tenant-email">E-mail *</label>
            <input
              id="tenant-email"
              pInputText
              type="email"
              class="km-full"
              placeholder="inquilino@email.com"
              formControlName="email"
            />
            <small class="km-field__hint">
              Obrigatório para emitir cobranças Pix/Boleto via Mercado Pago e liberar o Portal do
              Inquilino.
            </small>
            @if (isInvalid('email')) {
              <small class="km-field__error" role="alert">
                {{ emailErrorMessage() }}
              </small>
            }
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="tenant-profession">Profissão</label>
            <input
              id="tenant-profession"
              pInputText
              type="text"
              class="km-full"
              placeholder="Opcional"
              formControlName="profession"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="tenant-income">Renda mensal (R$)</label>
            <input
              id="tenant-income"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 0,00"
              formControlName="monthly_income_brl"
              kmBrlMoneyInput
            />
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="tenant-emerg-name">Contato de emergência</label>
            <input
              id="tenant-emerg-name"
              pInputText
              type="text"
              class="km-full"
              placeholder="Nome do contato"
              formControlName="emergency_contact_name"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="tenant-emerg-phone">Telefone de emergência</label>
            <input
              id="tenant-emerg-phone"
              pInputText
              type="tel"
              class="km-full km-numeric"
              placeholder="(11) 99999-9999"
              formControlName="emergency_contact_phone"
              (blur)="formatPhoneField('emergency_contact_phone')"
            />
          </div>
        </div>

        @if (!tenant()?.anonymized_at) {
          <label class="km-toggle-box" for="tenant-whatsapp-optin">
            <div class="km-toggle-box__copy">
              <strong>Receber notificações automáticas por WhatsApp</strong>
              <span class="km-toggle-box__hint">
                Envia cobranças Pix/Boleto, lembretes de vencimento, confirmações de pagamento e
                avisos de atraso automaticamente (mensagens sem resposta).
              </span>
              @if (tenant()?.whatsapp_opt_in_at; as optInAt) {
                <span class="km-toggle-box__hint km-numeric">
                  Consentimento registrado em {{ optInAt | date: 'dd/MM/yyyy HH:mm' }}
                </span>
              }
            </div>
            <p-toggleswitch
              inputId="tenant-whatsapp-optin"
              formControlName="whatsapp_notifications_enabled"
            />
          </label>
        }

        <div class="km-actions-row">
          <p-button
            type="button"
            severity="secondary"
            label="Cancelar"
            (onClick)="visibleChange.emit(false)"
          />
          <p-button
            type="submit"
            [label]="tenant() ? 'Salvar alterações' : 'Cadastrar inquilino'"
            icon="pi pi-check"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class TenantFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly tenantsService = inject(TenantsService);
  private readonly messageService = inject(MessageService);

  readonly visible = input.required<boolean>();
  readonly tenant = input<TenantResponse | null>(null);
  readonly visibleChange = output<boolean>();
  readonly saved = output<TenantResponse>();

  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected readonly dialogTitle = computed(() =>
    this.tenant() ? 'Editar Inquilino' : 'Novo Inquilino'
  );

  protected readonly isLegacyMissingEmail = computed(() => {
    const editing = this.tenant();
    return Boolean(editing && !editing.anonymized_at && !editing.email?.trim());
  });

  protected readonly form = this.fb.nonNullable.group({
    full_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    cpf: ['', [Validators.required, cpfValidator]],
    rg: ['', [Validators.maxLength(30)]],
    phone: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(30)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    profession: ['', [Validators.maxLength(120)]],
    monthly_income_brl: ['R$ 0,00'],
    emergency_contact_name: ['', [Validators.maxLength(150)]],
    emergency_contact_phone: ['', [Validators.maxLength(30)]],
    whatsapp_notifications_enabled: [true],
  });

  constructor() {
    effect(() => {
      if (!this.visible()) {
        return;
      }
      this.serverError.set(null);
      const editing = this.tenant();
      if (editing) {
        this.form.reset({
          full_name: editing.full_name,
          cpf: formatCpfCnpj(editing.cpf),
          rg: editing.rg ?? '',
          phone: formatPhoneBr(editing.phone),
          email: editing.email ?? '',
          profession: editing.profession ?? '',
          monthly_income_brl: formatCentsToBrl(editing.monthly_income_cents),
          emergency_contact_name: editing.emergency_contact_name ?? '',
          emergency_contact_phone: editing.emergency_contact_phone
            ? formatPhoneBr(editing.emergency_contact_phone)
            : '',
          whatsapp_notifications_enabled: editing.whatsapp_notifications_enabled,
        });
      } else {
        this.form.reset({
          full_name: '',
          cpf: '',
          rg: '',
          phone: '',
          email: '',
          profession: '',
          monthly_income_brl: 'R$ 0,00',
          emergency_contact_name: '',
          emergency_contact_phone: '',
          whatsapp_notifications_enabled: true,
        });
      }
    });
  }

  protected formatCpfField(): void {
    const formatted = formatCpfCnpj(this.form.controls.cpf.value);
    if (formatted !== this.form.controls.cpf.value) {
      this.form.controls.cpf.setValue(formatted);
    }
  }

  protected formatPhoneField(controlName: 'phone' | 'emergency_contact_phone'): void {
    const formatted = formatPhoneBr(this.form.controls[controlName].value);
    if (formatted !== this.form.controls[controlName].value) {
      this.form.controls[controlName].setValue(formatted);
    }
  }

  protected formatIncomeField(): void {
    const cents = Math.max(0, parseBrlInputToCents(this.form.controls.monthly_income_brl.value));
    this.form.controls.monthly_income_brl.setValue(formatCentsToBrl(cents));
  }

  protected isInvalid(name: keyof typeof this.form.controls): boolean {
    const ctrl = this.form.controls[name];
    return ctrl.invalid && (ctrl.touched || ctrl.dirty);
  }

  protected emailErrorMessage(): string {
    const ctrl = this.form.controls.email;
    if (ctrl.hasError('required')) {
      return 'O e-mail do inquilino é obrigatório.';
    }
    return 'Informe um e-mail válido.';
  }

  protected onSubmit(): void {
    const trimmedEmail = this.form.controls.email.value.trim();
    if (trimmedEmail !== this.form.controls.email.value) {
      this.form.controls.email.setValue(trimmedEmail);
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: TenantRequest = {
      full_name: raw.full_name.trim(),
      cpf: digitsOnly(raw.cpf),
      rg: raw.rg.trim() || null,
      phone: digitsOnly(raw.phone),
      email: raw.email.trim(),
      profession: raw.profession.trim() || null,
      monthly_income_cents: Math.max(0, parseBrlInputToCents(raw.monthly_income_brl)),
      emergency_contact_name: raw.emergency_contact_name.trim() || null,
      emergency_contact_phone: raw.emergency_contact_phone.trim()
        ? digitsOnly(raw.emergency_contact_phone)
        : null,
      whatsapp_notifications_enabled: raw.whatsapp_notifications_enabled,
    };

    this.saving.set(true);
    this.serverError.set(null);

    const editing = this.tenant();
    const request$ = editing
      ? this.tenantsService.updateTenant(editing.id, payload)
      : this.tenantsService.createTenant(payload);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (savedTenant) => {
        this.messageService.add({
          severity: 'success',
          summary: editing ? 'Inquilino atualizado' : 'Inquilino cadastrado',
          detail: `${savedTenant.full_name} salvo com sucesso.`,
        });
        this.saved.emit(savedTenant);
        this.visibleChange.emit(false);
      },
      error: (err: unknown) => {
        this.serverError.set(parseProblemDetail(err));
      },
    });
  }
}
