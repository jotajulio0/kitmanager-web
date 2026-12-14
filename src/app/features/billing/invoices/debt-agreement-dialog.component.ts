import { DatePipe } from '@angular/common';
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
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import {
  CreateDebtAgreementRequest,
  DebtAgreementResponse,
  InvoiceResponse,
  TenantResponse,
  UnitResponse,
} from '../../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../../core/api/problem-detail.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../../shared/directives/brl-money-input.directive';
import { CentsToBrlPipe } from '../../../shared/pipes/cents-to-brl.pipe';
import { InvoicesService } from './invoices.service';

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

@Component({
  selector: 'km-debt-agreement-dialog',
  imports: [
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    DatePickerModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    TextareaModule,
    KmBrlMoneyInputDirective,
    CentsToBrlPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-agreement-stack {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .km-inv-list {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      max-height: 180px;
      overflow-y: auto;
      padding: 0.5rem;
      border: 1px solid var(--km-border-subtle);
      border-radius: var(--km-radius-md);
      background: var(--km-bg-subtle);
    }

    .km-inv-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.4rem 0.55rem;
      border-radius: var(--km-radius-sm);
      background: var(--km-bg-surface);
      font-size: 0.84rem;
      cursor: pointer;
    }

    .km-form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.85rem;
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

    .km-preview-box {
      padding: 0.75rem 0.95rem;
      border-radius: var(--km-radius-md);
      background: var(--km-bg-subtle);
      border: 1px solid var(--km-border-subtle);
      font-size: 0.84rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .km-inline-error {
      padding: 0.75rem 0.9rem;
      border-radius: var(--km-radius-md);
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      font-size: 0.84rem;
    }

    .km-dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.65rem;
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
      header="Renegociar Dívida / Acordo"
      [style]="{ width: '600px', maxWidth: '95vw' }"
    >
      <div class="km-agreement-stack">
        @if (serverError(); as err) {
          <div class="km-inline-error" role="alert">
            <strong>{{ err.title }}</strong> — {{ err.detail }}
          </div>
        }

        <div class="km-field">
          <label class="km-field__label" for="agr-lease">Selecione o contrato com pendências</label>
          <p-select
            inputId="agr-lease"
            [options]="leaseOptions()"
            optionLabel="label"
            optionValue="value"
            [ngModel]="selectedLeaseId()"
            [ngModelOptions]="{ standalone: true }"
            (ngModelChange)="selectLease($event)"
            placeholder="Escolha um contrato com faturas em aberto ou em atraso"
            styleClass="km-full"
            appendTo="body"
          />
        </div>

        @if (eligibleInvoices().length > 0) {
          <div class="km-field">
            <span class="km-field__label">Faturas incluídas no acordo</span>
            <div class="km-inv-list">
              @for (inv of eligibleInvoices(); track inv.id) {
                <label class="km-inv-item">
                  <span style="display: inline-flex; align-items: center; gap: 0.5rem">
                    <input
                      type="checkbox"
                      [checked]="selectedIds().has(inv.id)"
                      (change)="toggleInvoice(inv.id)"
                    />
                    <span>
                      Venc. {{ inv.due_date | date: 'dd/MM/yyyy' }} ({{ inv.status === 'OVERDUE' ? 'Em atraso' : 'Pendente' }})
                    </span>
                  </span>
                  <strong class="km-numeric">{{ inv.total_due_cents | centsToBrl }}</strong>
                </label>
              }
            </div>
          </div>

          <div class="km-preview-box">
            <span>Dívida original selecionada ({{ selectedIds().size }} fatura(s)):</span>
            <strong class="km-numeric">{{ selectedOriginalTotalCents() | centsToBrl }}</strong>
          </div>
        } @else if (selectedLeaseId()) {
          <p class="km-page-subtitle" style="margin: 0">
            Nenhuma fatura pendente ou em atraso encontrada para este contrato.
          </p>
        }

        <form class="km-form-grid" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
          <div class="km-field">
            <label class="km-field__label" for="agr-total">Valor negociado total (R$) *</label>
            <input
              id="agr-total"
              pInputText
              kmBrlMoneyInput
              class="km-full km-numeric"
              formControlName="negotiated_brl"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="agr-down">Entrada (R$, opcional)</label>
            <input
              id="agr-down"
              pInputText
              kmBrlMoneyInput
              class="km-full km-numeric"
              formControlName="down_payment_brl"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="agr-inst">Parcelas (1 a 24) *</label>
            <p-inputnumber
              inputId="agr-inst"
              formControlName="installments_count"
              [min]="1"
              [max]="24"
              [useGrouping]="false"
              styleClass="km-full"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="agr-first">Primeiro vencimento *</label>
            <p-datepicker
              inputId="agr-first"
              formControlName="first_due_date"
              dateFormat="dd/mm/yy"
              appendTo="body"
              styleClass="km-full"
            />
          </div>

          <div class="km-field" style="grid-column: span 2">
            <label class="km-field__label" for="agr-notes">Observações do acordo</label>
            <textarea id="agr-notes" pTextarea rows="2" class="km-full" formControlName="notes"></textarea>
          </div>

          <div class="km-dialog-actions" style="grid-column: span 2">
            <p-button
              type="button"
              severity="secondary"
              [text]="true"
              label="Cancelar"
              [disabled]="saving()"
              (onClick)="visibleChange.emit(false)"
            />
            <p-button
              type="submit"
              icon="pi pi-handshake"
              label="Gerar parcelas do acordo"
              [loading]="saving()"
              [disabled]="saving() || selectedIds().size === 0"
            />
          </div>
        </form>
      </div>
    </p-dialog>
  `,
})
export class DebtAgreementDialogComponent implements OnChanges {
  private readonly fb = inject(FormBuilder);
  private readonly invoicesService = inject(InvoicesService);
  private readonly messageService = inject(MessageService);

  readonly visible = input<boolean>(false);
  readonly invoices = input<readonly InvoiceResponse[]>([]);
  readonly units = input<readonly UnitResponse[]>([]);
  readonly tenants = input<readonly TenantResponse[]>([]);
  readonly visibleChange = output<boolean>();
  readonly created = output<DebtAgreementResponse>();

  protected readonly selectedLeaseId = signal<string | null>(null);
  protected readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    negotiated_brl: ['', [Validators.required]],
    down_payment_brl: [''],
    installments_count: [3, [Validators.required, Validators.min(1), Validators.max(24)]],
    first_due_date: [new Date(), [Validators.required]],
    notes: [''],
  });

  protected readonly leaseOptions = computed(() => {
    const unitMap = new Map(this.units().map((u) => [u.id, u.identifier]));
    const tenantMap = new Map(this.tenants().map((t) => [t.id, t.full_name]));
    const byLease = new Map<string, { label: string; count: number }>();
    for (const inv of this.invoices()) {
      if (inv.status !== 'PENDING' && inv.status !== 'OVERDUE') {
        continue;
      }
      const existing = byLease.get(inv.lease_id);
      if (existing) {
        existing.count++;
      } else {
        byLease.set(inv.lease_id, {
          label: `${unitMap.get(inv.unit_id) ?? 'Unidade'} · ${tenantMap.get(inv.tenant_id) ?? 'Inquilino'}`,
          count: 1,
        });
      }
    }
    return Array.from(byLease.entries()).map(([id, info]) => ({
      value: id,
      label: `${info.label} (${info.count} em aberto)`,
    }));
  });

  protected readonly eligibleInvoices = computed(() => {
    const lid = this.selectedLeaseId();
    if (!lid) {
      return [];
    }
    return this.invoices().filter(
      (i) => i.lease_id === lid && (i.status === 'PENDING' || i.status === 'OVERDUE'),
    );
  });

  protected readonly selectedOriginalTotalCents = computed(() => {
    const ids = this.selectedIds();
    return this.eligibleInvoices()
      .filter((i) => ids.has(i.id))
      .reduce((acc, i) => acc + i.total_due_cents, 0);
  });

  ngOnChanges(): void {
    if (this.visible()) {
      this.serverError.set(null);
      this.selectedLeaseId.set(null);
      this.selectedIds.set(new Set());
      this.form.reset({
        negotiated_brl: '',
        down_payment_brl: '',
        installments_count: 3,
        first_due_date: new Date(),
        notes: '',
      });
    }
  }

  protected selectLease(leaseId: string | null): void {
    this.selectedLeaseId.set(leaseId);
    const eligible = this.eligibleInvoices();
    const allIds = new Set(eligible.map((i) => i.id));
    this.selectedIds.set(allIds);
    const total = eligible.reduce((acc, i) => acc + i.total_due_cents, 0);
    if (total > 0) {
      this.form.patchValue({ negotiated_brl: formatCentsToBrl(total) });
    }
  }

  protected toggleInvoice(id: string): void {
    const next = new Set(this.selectedIds());
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    this.selectedIds.set(next);
    const total = this.selectedOriginalTotalCents();
    if (total > 0) {
      this.form.patchValue({ negotiated_brl: formatCentsToBrl(total) });
    }
  }

  protected onSubmit(): void {
    if (this.form.invalid || this.selectedIds().size === 0) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const negotiatedCents = parseBrlInputToCents(raw.negotiated_brl);
    const downPaymentCents = Math.max(0, parseBrlInputToCents(raw.down_payment_brl));
    if (negotiatedCents <= 0) {
      this.serverError.set({
        status: 422,
        title: 'Valor inválido',
        detail: 'Informe um valor negociado total maior que zero.',
        fieldErrors: [],
      });
      return;
    }

    const payload: CreateDebtAgreementRequest = {
      invoice_ids: Array.from(this.selectedIds()),
      negotiated_total_cents: negotiatedCents,
      down_payment_cents: downPaymentCents,
      installments_count: raw.installments_count,
      first_due_date: toIsoDate(raw.first_due_date),
      notes: raw.notes.trim() ? raw.notes.trim() : null,
    };

    this.saving.set(true);
    this.serverError.set(null);
    this.invoicesService
      .createDebtAgreement(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (agreement) => {
          this.messageService.add({
            severity: 'success',
            summary: 'Acordo firmado',
            detail: `${agreement.generated_invoices?.length ?? agreement.installments_count} parcela(s) gerada(s) e faturas originais renegociadas.`,
          });
          this.created.emit(agreement);
          this.visibleChange.emit(false);
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }
}
