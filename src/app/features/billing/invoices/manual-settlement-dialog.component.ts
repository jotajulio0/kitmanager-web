import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { finalize } from 'rxjs';
import { InvoiceResponse, PaymentMethod } from '../../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../../core/api/problem-detail.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../../shared/directives/brl-money-input.directive';
import { InvoicesService } from './invoices.service';

interface MethodOption {
  label: string;
  value: PaymentMethod;
}

const METHOD_OPTIONS: MethodOption[] = [
  { label: 'Pix', value: 'PIX' },
  { label: 'Transferência Bancária', value: 'TRANSFER' },
  { label: 'Dinheiro', value: 'CASH' },
  { label: 'Boleto', value: 'BOLETO' },
];

function positiveCentsValidator(control: AbstractControl): ValidationErrors | null {
  const cents = parseBrlInputToCents(typeof control.value === 'string' ? control.value : '');
  return cents > 0 ? null : { minCents: true };
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `km-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

@Component({
  selector: 'km-manual-settlement-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    DatePickerModule,
    DialogModule,
    InputTextModule,
    SelectModule,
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
    }
    .km-field__error {
      font-size: 0.75rem;
      color: var(--km-status-danger-text);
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
      header="Registrar Baixa Manual"
      [style]="{ width: '480px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="pay-date">Data do pagamento *</label>
            <p-datepicker
              inputId="pay-date"
              formControlName="paid_at"
              dateFormat="dd/mm/yy"
              [showIcon]="true"
              [fluid]="true"
              appendTo="body"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="pay-method">Forma de pagamento *</label>
            <p-select
              inputId="pay-method"
              formControlName="payment_method"
              [options]="methodOptions"
              optionLabel="label"
              optionValue="value"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        </div>

        <div class="km-field">
          <label class="km-field__label" for="pay-amount">Valor recebido (R$) *</label>
          <input
            id="pay-amount"
            pInputText
            type="text"
            inputmode="numeric"
            class="km-full km-numeric"
            formControlName="paid_amount_brl"
            kmBrlMoneyInput
          />
          @if (form.controls.paid_amount_brl.invalid && form.controls.paid_amount_brl.touched) {
            <small class="km-field__error">Informe um valor recebido maior que zero.</small>
          }
        </div>

        <div class="km-field">
          <label class="km-field__label" for="pay-receipt">Comprovante (opcional)</label>
          <input
            id="pay-receipt"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            (change)="onReceiptFileSelected($event)"
          />
          @if (selectedReceiptName()) {
            <small class="km-field__hint">Arquivo selecionado: {{ selectedReceiptName() }}</small>
          }
        </div>

        <small class="km-field__hint km-numeric">
          Chave de idempotência ativa: {{ idempotencyKey() }}
        </small>

        <div class="km-actions-row">
          <p-button
            type="button"
            severity="secondary"
            label="Cancelar"
            [disabled]="submitting()"
            (onClick)="visibleChange.emit(false)"
          />
          <p-button
            type="submit"
            label="Confirmar recebimento"
            icon="pi pi-check"
            [loading]="submitting()"
            [disabled]="submitting()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class ManualSettlementDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly invoicesService = inject(InvoicesService);
  private readonly messageService = inject(MessageService);

  readonly visible = input.required<boolean>();
  readonly invoice = input<InvoiceResponse | null>(null);
  readonly visibleChange = output<boolean>();
  readonly settled = output<InvoiceResponse>();

  protected readonly methodOptions = METHOD_OPTIONS;
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly selectedReceiptName = signal<string | null>(null);

  /**
   * Generated ONCE when the modal opens and preserved across retries on error
   * so network timeouts can never produce duplicate settlements.
   */
  private readonly _idempotencyKey = signal<string>('');
  readonly idempotencyKey = this._idempotencyKey.asReadonly();

  protected readonly form = this.fb.nonNullable.group({
    paid_at: [new Date(), [Validators.required]],
    payment_method: ['PIX' as PaymentMethod, [Validators.required]],
    paid_amount_brl: ['R$ 0,00', [Validators.required, positiveCentsValidator]],
  });

  private wasOpen = false;

  constructor() {
    effect(() => {
      const isOpen = this.visible();
      const inv = this.invoice();

      if (isOpen && !this.wasOpen) {
        this.wasOpen = true;
        this._idempotencyKey.set(generateIdempotencyKey());
        this.serverError.set(null);
        this.selectedReceiptName.set(null);
        this.form.reset({
          paid_at: new Date(),
          payment_method: 'PIX',
          paid_amount_brl: formatCentsToBrl(inv?.total_due_cents ?? 0),
        });
      } else if (!isOpen && this.wasOpen) {
        this.wasOpen = false;
      }
    });
  }

  protected formatAmountField(): void {
    const cents = Math.max(0, parseBrlInputToCents(this.form.controls.paid_amount_brl.value));
    this.form.controls.paid_amount_brl.setValue(formatCentsToBrl(cents));
  }

  protected onReceiptFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0] ?? null;
    this.selectedReceiptName.set(file ? file.name : null);
  }

  protected onSubmit(): void {
    const inv = this.invoice();
    if (!inv || this.form.invalid || this.submitting()) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.submitting.set(true);
    this.serverError.set(null);

    this.invoicesService
      .payInvoice(
        inv.id,
        {
          paid_amount_cents: parseBrlInputToCents(raw.paid_amount_brl),
          payment_method: raw.payment_method,
          paid_at: raw.paid_at.toISOString(),
          receipt_storage_key: this.selectedReceiptName(),
        },
        this._idempotencyKey()
      )
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (updatedInvoice) => {
          this.messageService.add({
            severity: 'success',
            summary: 'Pagamento registrado',
            detail: `Fatura liquidada com sucesso (${formatCentsToBrl(updatedInvoice.paid_amount_cents)}).`,
          });
          this.settled.emit(updatedInvoice);
          this.visibleChange.emit(false);
        },
        error: (err: unknown) => {
          // Keep the exact same idempotencyKey so a retry replays safely.
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }
}
