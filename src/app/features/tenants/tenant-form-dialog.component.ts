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
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import { DocumentType, TenantRequest, TenantResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { ViaCepService } from '../../core/api/viacep.service';
import {
  digitsOnly,
  formatCpfCnpj,
  formatPhoneBr,
  isValidCnpj,
  isValidCpf,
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
    SelectButtonModule,
    TextareaModule,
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
  `,
  template: `
    <p-dialog
      [visible]="visible()"
      (visibleChange)="visibleChange.emit($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [header]="dialogTitle()"
      [style]="{ width: '720px', maxWidth: '95vw' }"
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
        <div class="km-form-grid">
          <div class="km-field">
            <span class="km-field__label">Tipo de pessoa</span>
            <p-selectbutton
              formControlName="document_type"
              [options]="docTypeOptions"
              optionLabel="label"
              optionValue="value"
              [allowEmpty]="false"
              (onChange)="onDocumentTypeChange()"
            />
          </div>
          <div class="km-field">
            <label class="km-field__label" for="tenant-code">Código interno (opcional)</label>
            <input
              id="tenant-code"
              pInputText
              type="text"
              class="km-full"
              placeholder="Ex.: INQ-042"
              formControlName="internal_code"
            />
          </div>
        </div>

        <div class="km-field">
          <label class="km-field__label" for="tenant-name">
            {{ form.controls.document_type.value === 'CNPJ' ? 'Razão social *' : 'Nome completo *' }}
          </label>
          <input
            id="tenant-name"
            pInputText
            type="text"
            class="km-full"
            placeholder="Nome completo ou razão social"
            formControlName="full_name"
          />
          @if (isInvalid('full_name')) {
            <small class="km-field__error">Informe entre 2 e 150 caracteres.</small>
          }
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="tenant-cpf">
              {{ form.controls.document_type.value === 'CNPJ' ? 'CNPJ *' : 'CPF *' }}
            </label>
            <input
              id="tenant-cpf"
              pInputText
              type="text"
              inputmode="numeric"
              [attr.maxlength]="form.controls.document_type.value === 'CNPJ' ? 18 : 14"
              class="km-full km-numeric"
              [placeholder]="form.controls.document_type.value === 'CNPJ' ? '00.000.000/0000-00' : '000.000.000-00'"
              formControlName="cpf"
              (blur)="formatCpfField()"
            />
            @if (isInvalid('cpf')) {
              <small class="km-field__error">
                Informe um {{ form.controls.document_type.value }} válido.
              </small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="tenant-rg">RG / Órgão Emissor</label>
            <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 0.5rem">
              <input
                id="tenant-rg"
                pInputText
                type="text"
                class="km-full"
                placeholder="Número do RG"
                formControlName="rg"
              />
              <input
                pInputText
                type="text"
                class="km-full"
                placeholder="SSP/SP"
                formControlName="rg_issuer"
              />
            </div>
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="tenant-birth">Data de nascimento</label>
            <input
              id="tenant-birth"
              pInputText
              type="date"
              class="km-full"
              formControlName="birth_date"
            />
          </div>
          <div class="km-field">
            <label class="km-field__label" for="tenant-marital">Estado civil / Nacionalidade</label>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem">
              <input
                id="tenant-marital"
                pInputText
                type="text"
                class="km-full"
                placeholder="Solteiro(a), Casado(a)..."
                formControlName="marital_status"
              />
              <input
                pInputText
                type="text"
                class="km-full"
                placeholder="Brasileiro(a)"
                formControlName="nationality"
              />
            </div>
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

        <details>
          <summary style="cursor: pointer; font-size: 0.85rem; font-weight: 600; color: var(--km-text-primary); margin-bottom: 0.65rem">
            Endereço completo, Fiador e Observações (usados no PDF do contrato)
          </summary>
          <div style="display: flex; flex-direction: column; gap: 0.85rem; padding-top: 0.5rem">
            <div class="km-form-grid">
              <div class="km-field">
                <label class="km-field__label" for="tenant-cep">CEP</label>
                <input
                  id="tenant-cep"
                  pInputText
                  type="text"
                  inputmode="numeric"
                  class="km-full km-numeric"
                  placeholder="01001-000"
                  formControlName="zip_code"
                  (blur)="lookupCep()"
                />
              </div>
              <div class="km-field">
                <label class="km-field__label" for="tenant-street">Logradouro</label>
                <input id="tenant-street" pInputText type="text" class="km-full" formControlName="street" />
              </div>
              <div class="km-field">
                <label class="km-field__label" for="tenant-number">Número / Compl.</label>
                <div style="display: grid; grid-template-columns: 1fr 2fr; gap: 0.5rem">
                  <input id="tenant-number" pInputText type="text" class="km-full" placeholder="Nº" formControlName="number" />
                  <input pInputText type="text" class="km-full" placeholder="Complemento" formControlName="complement" />
                </div>
              </div>
              <div class="km-field">
                <label class="km-field__label" for="tenant-neigh">Bairro / Cidade / UF</label>
                <div style="display: grid; grid-template-columns: 1fr 1fr 64px; gap: 0.45rem">
                  <input id="tenant-neigh" pInputText type="text" class="km-full" placeholder="Bairro" formControlName="neighborhood" />
                  <input pInputText type="text" class="km-full" placeholder="Cidade" formControlName="city" />
                  <input pInputText type="text" maxlength="2" class="km-full" placeholder="UF" formControlName="state" />
                </div>
              </div>
            </div>

            <div class="km-form-grid">
              <div class="km-field">
                <label class="km-field__label" for="tenant-gname">Fiador — Nome completo</label>
                <input id="tenant-gname" pInputText type="text" class="km-full" formControlName="guarantor_name" />
              </div>
              <div class="km-field">
                <label class="km-field__label" for="tenant-gdoc">Fiador — CPF/CNPJ</label>
                <input id="tenant-gdoc" pInputText type="text" inputmode="numeric" class="km-full km-numeric" formControlName="guarantor_document" />
              </div>
              <div class="km-field">
                <label class="km-field__label" for="tenant-gphone">Fiador — Telefone</label>
                <input id="tenant-gphone" pInputText type="tel" class="km-full" formControlName="guarantor_phone" />
              </div>
              <div class="km-field">
                <label class="km-field__label" for="tenant-gemail">Fiador — E-mail</label>
                <input id="tenant-gemail" pInputText type="email" class="km-full" formControlName="guarantor_email" />
              </div>
            </div>

            <div class="km-field">
              <label class="km-field__label" for="tenant-notes">Observações internas</label>
              <textarea id="tenant-notes" pTextarea rows="2" class="km-full" formControlName="notes"></textarea>
            </div>
          </div>
        </details>

        @if (!tenant()?.anonymized_at) {
          <label class="km-toggle-row km-toggle-row--standalone" for="tenant-whatsapp-optin">
            <div class="km-toggle-row__copy">
              <strong>Receber notificações automáticas por WhatsApp</strong>
              <span class="km-toggle-row__hint">
                Envia cobranças Pix/Boleto, lembretes de vencimento, confirmações de pagamento e
                avisos de atraso automaticamente (mensagens sem resposta).
              </span>
              @if (tenant()?.whatsapp_opt_in_at; as optInAt) {
                <span class="km-toggle-row__meta km-numeric">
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
  private readonly viaCep = inject(ViaCepService);
  private readonly messageService = inject(MessageService);

  protected readonly docTypeOptions: { label: string; value: DocumentType }[] = [
    { label: 'Pessoa Física (CPF)', value: 'CPF' },
    { label: 'Pessoa Jurídica (CNPJ)', value: 'CNPJ' },
  ];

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
    document_type: ['CPF' as DocumentType, [Validators.required]],
    internal_code: ['', [Validators.maxLength(40)]],
    full_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    cpf: ['', [Validators.required, (ctrl: AbstractControl): ValidationErrors | null => this.validateDocument(ctrl)]],
    rg: ['', [Validators.maxLength(30)]],
    rg_issuer: ['', [Validators.maxLength(30)]],
    birth_date: [''],
    nationality: [''],
    marital_status: [''],
    phone: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(30)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    zip_code: [''],
    street: [''],
    number: [''],
    complement: [''],
    neighborhood: [''],
    city: [''],
    state: ['', [Validators.maxLength(2)]],
    profession: ['', [Validators.maxLength(120)]],
    monthly_income_brl: ['R$ 0,00'],
    emergency_contact_name: ['', [Validators.maxLength(150)]],
    emergency_contact_phone: ['', [Validators.maxLength(30)]],
    guarantor_name: ['', [Validators.maxLength(150)]],
    guarantor_document: ['', [Validators.maxLength(18)]],
    guarantor_phone: ['', [Validators.maxLength(30)]],
    guarantor_email: ['', [Validators.email, Validators.maxLength(255)]],
    notes: ['', [Validators.maxLength(2000)]],
    whatsapp_notifications_enabled: [true],
  });

  private validateDocument(control: AbstractControl): ValidationErrors | null {
    const raw = String(control.value ?? '');
    const digits = digitsOnly(raw);
    if (!digits) {
      return null;
    }
    const type = this.form?.controls.document_type.value ?? 'CPF';
    const valid = type === 'CNPJ' ? isValidCnpj(digits) : isValidCpf(digits);
    return valid ? null : { invalidDocument: true };
  }

  protected onDocumentTypeChange(): void {
    this.form.controls.cpf.updateValueAndValidity();
  }

  protected lookupCep(): void {
    const digits = digitsOnly(this.form.controls.zip_code.value);
    if (digits.length !== 8) {
      return;
    }
    this.viaCep.lookup(digits).subscribe({
      next: (res) => {
        if (res.status !== 'found') {
          return;
        }
        const addr = res.address;
        this.form.patchValue({
          street: addr.street || this.form.controls.street.value,
          neighborhood: addr.neighborhood || this.form.controls.neighborhood.value,
          city: addr.city || this.form.controls.city.value,
          state: addr.state || this.form.controls.state.value,
        });
      },
    });
  }

  constructor() {
    effect(() => {
      if (!this.visible()) {
        return;
      }
      this.serverError.set(null);
      const editing = this.tenant();
      if (editing) {
        this.form.reset({
          document_type: editing.document_type ?? 'CPF',
          internal_code: editing.internal_code ?? '',
          full_name: editing.full_name,
          cpf: formatCpfCnpj(editing.cpf),
          rg: editing.rg ?? '',
          rg_issuer: editing.rg_issuer ?? '',
          birth_date: editing.birth_date ?? '',
          nationality: editing.nationality ?? '',
          marital_status: editing.marital_status ?? '',
          phone: formatPhoneBr(editing.phone),
          email: editing.email ?? '',
          zip_code: editing.zip_code ?? '',
          street: editing.street ?? '',
          number: editing.number ?? '',
          complement: editing.complement ?? '',
          neighborhood: editing.neighborhood ?? '',
          city: editing.city ?? '',
          state: editing.state ?? '',
          profession: editing.profession ?? '',
          monthly_income_brl: formatCentsToBrl(editing.monthly_income_cents),
          emergency_contact_name: editing.emergency_contact_name ?? '',
          emergency_contact_phone: editing.emergency_contact_phone
            ? formatPhoneBr(editing.emergency_contact_phone)
            : '',
          guarantor_name: editing.guarantor_name ?? '',
          guarantor_document: editing.guarantor_document ? formatCpfCnpj(editing.guarantor_document) : '',
          guarantor_phone: editing.guarantor_phone ? formatPhoneBr(editing.guarantor_phone) : '',
          guarantor_email: editing.guarantor_email ?? '',
          notes: editing.notes ?? '',
          whatsapp_notifications_enabled: editing.whatsapp_notifications_enabled,
        });
      } else {
        this.form.reset({
          document_type: 'CPF',
          internal_code: '',
          full_name: '',
          cpf: '',
          rg: '',
          rg_issuer: '',
          birth_date: '',
          nationality: '',
          marital_status: '',
          phone: '',
          email: '',
          zip_code: '',
          street: '',
          number: '',
          complement: '',
          neighborhood: '',
          city: '',
          state: '',
          profession: '',
          monthly_income_brl: 'R$ 0,00',
          emergency_contact_name: '',
          emergency_contact_phone: '',
          guarantor_name: '',
          guarantor_document: '',
          guarantor_phone: '',
          guarantor_email: '',
          notes: '',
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
    const opt = (v: string): string | null => (v.trim() ? v.trim() : null);
    const payload: TenantRequest = {
      document_type: raw.document_type,
      internal_code: opt(raw.internal_code),
      full_name: raw.full_name.trim(),
      cpf: digitsOnly(raw.cpf),
      rg: opt(raw.rg),
      rg_issuer: opt(raw.rg_issuer),
      birth_date: opt(raw.birth_date),
      nationality: opt(raw.nationality),
      marital_status: opt(raw.marital_status),
      phone: digitsOnly(raw.phone),
      email: raw.email.trim(),
      zip_code: opt(raw.zip_code),
      street: opt(raw.street),
      number: opt(raw.number),
      complement: opt(raw.complement),
      neighborhood: opt(raw.neighborhood),
      city: opt(raw.city),
      state: opt(raw.state)?.toUpperCase() ?? null,
      profession: opt(raw.profession),
      monthly_income_cents: Math.max(0, parseBrlInputToCents(raw.monthly_income_brl)),
      emergency_contact_name: opt(raw.emergency_contact_name),
      emergency_contact_phone: raw.emergency_contact_phone.trim()
        ? digitsOnly(raw.emergency_contact_phone)
        : null,
      guarantor_name: opt(raw.guarantor_name),
      guarantor_document: raw.guarantor_document.trim() ? digitsOnly(raw.guarantor_document) : null,
      guarantor_phone: raw.guarantor_phone.trim() ? digitsOnly(raw.guarantor_phone) : null,
      guarantor_email: opt(raw.guarantor_email),
      notes: opt(raw.notes),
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
