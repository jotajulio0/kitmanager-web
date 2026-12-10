import {
  ChangeDetectionStrategy,
  Component,
  OnChanges,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import {
  CreateInvoiceRequest,
  InvoiceResponse,
  LeaseResponse,
  PaymentMethod,
  TenantResponse,
  UnitResponse,
} from '../../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../../core/api/problem-detail.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../../shared/directives/brl-money-input.directive';
import { InvoicesService } from './invoices.service';

type ManualChargeKind = 'MONTHLY' | 'EXTRA' | 'DEPOSIT';

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

@Component({
  selector: 'km-create-invoice-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    DatePickerModule,
    DialogModule,
    InputTextModule,
    SelectModule,
    SelectButtonModule,
    TextareaModule,
    ToggleSwitchModule,
    KmBrlMoneyInputDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.9rem;
    }

    @media (max-width: 600px) {
      .km-form-grid {
        grid-template-columns: 1fr;
      }
    }

    .km-span-2 {
      grid-column: span 2;
    }

    @media (max-width: 600px) {
      .km-span-2 {
        grid-column: span 1;
      }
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

    .km-toggle-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.75rem 0.95rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-border-subtle);
      background: var(--km-bg-subtle);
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
      margin-top: 0.35rem;
    }

    .km-full {
      width: 100%;
    }
  `,
  template: `
    <p-dialog
      [visible]="visible()"
      (visibleChange)="onVisibleChange($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      header="Nova Cobrança"
      [style]="{ width: '600px', maxWidth: '95vw' }"
    >
      @if (serverError(); as err) {
        <div class="km-inline-error" role="alert">
          <strong>{{ err.title }}</strong> — {{ err.detail }}
        </div>
      }

      <form class="km-form-grid" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-field km-span-2">
          <span class="km-field__label">Tipo de cobrança</span>
          <p-selectbutton
            formControlName="charge_kind"
            [options]="chargeKindOptions"
            optionLabel="label"
            optionValue="value"
            [allowEmpty]="false"
          />
        </div>

        <div class="km-field km-span-2">
          <label class="km-field__label" for="inv-lease">Contrato *</label>
          <p-select
            inputId="inv-lease"
            formControlName="lease_id"
            [options]="leaseOptions()"
            optionLabel="label"
            optionValue="value"
            placeholder="Selecione um contrato ativo"
            [filter]="true"
            styleClass="km-full"
            appendTo="body"
            (onChange)="onLeaseSelected($event.value)"
          />
        </div>

        <div class="km-field">
          <label class="km-field__label" for="inv-ref">Competência (mês/ano) *</label>
          <p-datepicker
            inputId="inv-ref"
            formControlName="reference_date"
            view="month"
            dateFormat="mm/yy"
            appendTo="body"
            styleClass="km-full"
          />
        </div>

        <div class="km-field">
          <label class="km-field__label" for="inv-due">Data de vencimento *</label>
          <p-datepicker
            inputId="inv-due"
            formControlName="due_date"
            dateFormat="dd/mm/yy"
            appendTo="body"
            styleClass="km-full"
          />
        </div>

        @if (form.controls.charge_kind.value === 'MONTHLY') {
          <div class="km-field">
            <label class="km-field__label" for="inv-rent">Aluguel (R$)</label>
            <input id="inv-rent" pInputText kmBrlMoneyInput class="km-full km-numeric" formControlName="rent_brl" />
          </div>
          <div class="km-field">
            <label class="km-field__label" for="inv-condo">Condomínio (R$)</label>
            <input id="inv-condo" pInputText kmBrlMoneyInput class="km-full km-numeric" formControlName="condo_brl" />
          </div>
          <div class="km-field">
            <label class="km-field__label" for="inv-iptu">IPTU (R$)</label>
            <input id="inv-iptu" pInputText kmBrlMoneyInput class="km-full km-numeric" formControlName="iptu_brl" />
          </div>
          <div class="km-field">
            <label class="km-field__label" for="inv-disc">Desconto (R$)</label>
            <input id="inv-disc" pInputText kmBrlMoneyInput class="km-full km-numeric" formControlName="discount_brl" />
          </div>
        }

        @if (form.controls.charge_kind.value === 'MONTHLY' || form.controls.charge_kind.value === 'EXTRA') {
          <div class="km-field">
            <label class="km-field__label" for="inv-extra">
              {{ form.controls.charge_kind.value === 'EXTRA' ? 'Valor da cobrança extra (R$) *' : 'Taxa extra (R$)' }}
            </label>
            <input id="inv-extra" pInputText kmBrlMoneyInput class="km-full km-numeric" formControlName="extra_brl" />
          </div>
          <div class="km-field">
            <label class="km-field__label" for="inv-extra-desc">Descrição da cobrança extra</label>
            <input
              id="inv-extra-desc"
              pInputText
              type="text"
              class="km-full"
              placeholder="Ex.: Reparo hidráulico, taxa de pintura..."
              formControlName="extra_description"
            />
          </div>
        }

        @if (form.controls.charge_kind.value === 'DEPOSIT') {
          <div class="km-field km-span-2">
            <label class="km-field__label" for="inv-dep">Valor da caução (R$) *</label>
            <input id="inv-dep" pInputText kmBrlMoneyInput class="km-full km-numeric" formControlName="deposit_brl" />
          </div>
        }

        <div class="km-field km-span-2">
          <label class="km-field__label" for="inv-note">Observação na fatura (visível ao inquilino)</label>
          <input
            id="inv-note"
            pInputText
            type="text"
            class="km-full"
            placeholder="Ex.: Referente ao ajuste acordado"
            formControlName="billing_note"
          />
        </div>

        <div class="km-field km-span-2">
          <label class="km-field__label" for="inv-internal">Anotação interna (privada)</label>
          <textarea
            id="inv-internal"
            pTextarea
            rows="2"
            class="km-full"
            formControlName="internal_notes"
          ></textarea>
        </div>

        <div class="km-span-2 km-toggle-box">
          <div>
            <strong style="font-size: 0.875rem">Já recebi este pagamento</strong>
            <div style="font-size: 0.78rem; color: var(--km-text-secondary)">
              Lança a fatura diretamente como <strong>Paga</strong> no fluxo de caixa, sem gerar cobrança online nem disparar WhatsApp.
            </div>
          </div>
          <p-toggleswitch formControlName="already_paid" />
        </div>

        @if (form.controls.already_paid.value) {
          <div class="km-field km-span-2">
            <label class="km-field__label" for="inv-method">Forma de recebimento *</label>
            <p-select
              inputId="inv-method"
              formControlName="payment_method"
              [options]="paymentMethodOptions"
              optionLabel="label"
              optionValue="value"
              styleClass="km-full"
              appendTo="body"
            />
          </div>
        }

        <div class="km-span-2 km-dialog-actions">
          <p-button
            type="button"
            severity="secondary"
            [text]="true"
            label="Cancelar"
            [disabled]="saving()"
            (onClick)="onVisibleChange(false)"
          />
          <p-button
            type="submit"
            icon="pi pi-check"
            [label]="form.controls.already_paid.value ? 'Registrar recebimento' : 'Criar cobrança'"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class CreateInvoiceDialogComponent implements OnChanges {
  private readonly fb = inject(FormBuilder);
  private readonly invoicesService = inject(InvoicesService);
  private readonly messageService = inject(MessageService);

  readonly visible = input<boolean>(false);
  readonly leases = input<readonly LeaseResponse[]>([]);
  readonly units = input<readonly UnitResponse[]>([]);
  readonly tenants = input<readonly TenantResponse[]>([]);
  readonly visibleChange = output<boolean>();
  readonly created = output<InvoiceResponse>();

  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected readonly chargeKindOptions: { label: string; value: ManualChargeKind }[] = [
    { label: 'Aluguel mensal', value: 'MONTHLY' },
    { label: 'Cobrança extra', value: 'EXTRA' },
    { label: 'Caução', value: 'DEPOSIT' },
  ];

  protected readonly paymentMethodOptions: { label: string; value: PaymentMethod }[] = [
    { label: 'Pix', value: 'PIX' },
    { label: 'Dinheiro', value: 'CASH' },
    { label: 'Transferência Bancária', value: 'TRANSFER' },
    { label: 'Boleto', value: 'BOLETO' },
  ];

  protected readonly form = this.fb.nonNullable.group({
    charge_kind: ['MONTHLY' as ManualChargeKind, [Validators.required]],
    lease_id: ['', [Validators.required]],
    reference_date: [new Date(), [Validators.required]],
    due_date: [new Date(), [Validators.required]],
    rent_brl: [''],
    condo_brl: [''],
    iptu_brl: [''],
    extra_brl: [''],
    extra_description: [''],
    deposit_brl: [''],
    discount_brl: [''],
    billing_note: [''],
    internal_notes: [''],
    already_paid: [false],
    payment_method: ['PIX' as PaymentMethod],
  });

  protected readonly leaseOptions = computed(() => {
    const unitMap = new Map(this.units().map((u) => [u.id, u.identifier]));
    const tenantMap = new Map(this.tenants().map((t) => [t.id, t.full_name]));
    return this.leases()
      .filter((l) => l.status === 'ACTIVE')
      .map((l) => ({
        value: l.id,
        label: `${unitMap.get(l.unit_id) ?? 'Unidade'} · ${tenantMap.get(l.tenant_id) ?? 'Inquilino'}`,
      }));
  });

  ngOnChanges(): void {
    if (this.visible()) {
      this.serverError.set(null);
      const today = new Date();
      this.form.reset({
        charge_kind: 'MONTHLY',
        lease_id: '',
        reference_date: new Date(today.getFullYear(), today.getMonth(), 1),
        due_date: today,
        rent_brl: '',
        condo_brl: '',
        iptu_brl: '',
        extra_brl: '',
        extra_description: '',
        deposit_brl: '',
        discount_brl: '',
        billing_note: '',
        internal_notes: '',
        already_paid: false,
        payment_method: 'PIX',
      });
    }
  }

  protected onVisibleChange(next: boolean): void {
    this.visibleChange.emit(next);
  }

  protected onLeaseSelected(leaseId: string): void {
    const lease = this.leases().find((l) => l.id === leaseId);
    if (!lease) {
      return;
    }
    const now = new Date();
    const dueDate = new Date(now.getFullYear(), now.getMonth(), Math.min(28, lease.due_day));
    this.form.patchValue({
      due_date: dueDate,
      rent_brl: formatCentsToBrl(lease.rent_amount_cents),
      condo_brl: lease.condo_fee_cents > 0 ? formatCentsToBrl(lease.condo_fee_cents) : '',
      iptu_brl: lease.iptu_fee_cents > 0 ? formatCentsToBrl(lease.iptu_fee_cents) : '',
      deposit_brl: lease.deposit_amount_cents > 0 ? formatCentsToBrl(lease.deposit_amount_cents) : '',
    });
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const refMonthDate = new Date(raw.reference_date.getFullYear(), raw.reference_date.getMonth(), 1);
    const opt = (v: string): string | null => (v.trim() ? v.trim() : null);

    const payload: CreateInvoiceRequest = {
      lease_id: raw.lease_id,
      charge_kind: raw.charge_kind,
      reference_month: toIsoDate(refMonthDate),
      due_date: toIsoDate(raw.due_date),
      rent_cents: raw.charge_kind === 'MONTHLY' ? Math.max(0, parseBrlInputToCents(raw.rent_brl)) : 0,
      condo_cents: raw.charge_kind === 'MONTHLY' ? Math.max(0, parseBrlInputToCents(raw.condo_brl)) : 0,
      iptu_cents: raw.charge_kind === 'MONTHLY' ? Math.max(0, parseBrlInputToCents(raw.iptu_brl)) : 0,
      extra_cents:
        raw.charge_kind === 'MONTHLY' || raw.charge_kind === 'EXTRA'
          ? Math.max(0, parseBrlInputToCents(raw.extra_brl))
          : 0,
      extra_description: opt(raw.extra_description),
      deposit_cents: raw.charge_kind === 'DEPOSIT' ? Math.max(0, parseBrlInputToCents(raw.deposit_brl)) : 0,
      discount_cents: raw.charge_kind === 'MONTHLY' ? Math.max(0, parseBrlInputToCents(raw.discount_brl)) : 0,
      billing_note: opt(raw.billing_note),
      internal_notes: opt(raw.internal_notes),
      already_paid: raw.already_paid,
      payment_method: raw.already_paid ? raw.payment_method : null,
      issue_gateway_charge: false,
    };

    this.saving.set(true);
    this.serverError.set(null);
    this.invoicesService
      .createInvoice(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (inv) => {
          this.messageService.add({
            severity: 'success',
            summary: raw.already_paid ? 'Recebimento registrado' : 'Cobrança criada',
            detail: raw.already_paid
              ? 'A fatura foi registrada como paga no fluxo de caixa.'
              : 'Nova cobrança criada com sucesso.',
          });
          this.created.emit(inv);
          this.visibleChange.emit(false);
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }
}
