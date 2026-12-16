import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import {
  ExpenseCategory,
  ExpenseRequest,
  ExpenseResponse,
  PropertyResponse,
  UnitResponse,
} from '../../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../../core/api/problem-detail.util';
import { formatIsoDateOnly } from '../../../core/utils/download.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../../shared/directives/brl-money-input.directive';
import { ExpensesService } from './expenses.service';

const CATEGORY_OPTIONS: { label: string; value: ExpenseCategory }[] = [
  { label: 'Manutenção', value: 'MAINTENANCE' },
  { label: 'IPTU / Impostos', value: 'TAX_IPTU' },
  { label: 'Água / Energia / Gás', value: 'UTILITY' },
  { label: 'Reforma', value: 'RENOVATION' },
  { label: 'Outros', value: 'OTHER' },
];

function positiveCentsValidator(control: AbstractControl): ValidationErrors | null {
  const cents = parseBrlInputToCents(typeof control.value === 'string' ? control.value : '');
  return cents > 0 ? null : { minCents: true };
}

function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

@Component({
  selector: 'km-expense-form-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    DatePickerModule,
    DialogModule,
    InputTextModule,
    SelectModule,
    TextareaModule,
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
      [header]="expense() ? 'Editar Despesa' : 'Nova Despesa'"
      [style]="{ width: '560px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="exp-property">Empreendimento *</label>
            <p-select
              inputId="exp-property"
              formControlName="property_id"
              [options]="propertyOptions()"
              optionLabel="label"
              optionValue="value"
              placeholder="Selecione"
              [fluid]="true"
              appendTo="body"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="exp-unit">Unidade (opcional)</label>
            <p-select
              inputId="exp-unit"
              formControlName="unit_id"
              [options]="unitOptions()"
              optionLabel="label"
              optionValue="value"
              placeholder="Despesa geral do empreendimento"
              [showClear]="true"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="exp-category">Categoria *</label>
            <p-select
              inputId="exp-category"
              formControlName="category"
              [options]="categoryOptions"
              optionLabel="label"
              optionValue="value"
              [fluid]="true"
              appendTo="body"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="exp-date">Data *</label>
            <p-datepicker
              inputId="exp-date"
              formControlName="expense_date"
              dateFormat="dd/mm/yy"
              [showIcon]="true"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        </div>

        <div class="km-field">
          <label class="km-field__label" for="exp-amount">Valor (R$) *</label>
          <input
            id="exp-amount"
            pInputText
            type="text"
            inputmode="numeric"
            class="km-full km-numeric"
            placeholder="R$ 0,00"
            formControlName="amount_brl"
            kmBrlMoneyInput
          />
          @if (form.controls.amount_brl.invalid && form.controls.amount_brl.touched) {
            <small class="km-field__error">Informe um valor maior que zero.</small>
          }
        </div>

        <div class="km-field">
          <label class="km-field__label" for="exp-desc">Descrição *</label>
          <textarea
            id="exp-desc"
            pTextarea
            rows="3"
            class="km-full"
            placeholder="Ex.: Troca de fechadura da Unidade 02, IPTU parcela 05..."
            formControlName="description"
          ></textarea>
          @if (form.controls.description.invalid && form.controls.description.touched) {
            <small class="km-field__error">Informe entre 2 e 500 caracteres.</small>
          }
        </div>

        <div class="km-actions-row">
          <p-button
            type="button"
            severity="secondary"
            label="Cancelar"
            (onClick)="visibleChange.emit(false)"
          />
          <p-button
            type="submit"
            [label]="expense() ? 'Salvar alterações' : 'Registrar despesa'"
            icon="pi pi-check"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class ExpenseFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly expensesService = inject(ExpensesService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input.required<boolean>();
  readonly expense = input<ExpenseResponse | null>(null);
  readonly properties = input.required<readonly PropertyResponse[]>();
  readonly units = input.required<readonly UnitResponse[]>();
  readonly visibleChange = output<boolean>();
  readonly saved = output<ExpenseResponse>();

  protected readonly categoryOptions = CATEGORY_OPTIONS;
  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly selectedPropertyId = signal<string>('');

  protected readonly propertyOptions = computed(() =>
    this.properties().map((p) => ({ label: p.name, value: p.id }))
  );

  protected readonly unitOptions = computed(() => {
    const propId = this.selectedPropertyId();
    return this.units()
      .filter((u) => !propId || u.property_id === propId)
      .map((u) => ({ label: u.identifier, value: u.id }));
  });

  protected readonly form = this.fb.nonNullable.group({
    property_id: ['', [Validators.required]],
    unit_id: ['' as string | null],
    category: ['MAINTENANCE' as ExpenseCategory, [Validators.required]],
    expense_date: [new Date(), [Validators.required]],
    amount_brl: ['', [Validators.required, positiveCentsValidator]],
    description: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(500)]],
  });

  constructor() {
    this.form.controls.property_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((propId) => {
        this.selectedPropertyId.set(propId);
        const currentUnit = this.form.controls.unit_id.value;
        if (currentUnit && !this.units().some((u) => u.id === currentUnit && u.property_id === propId)) {
          this.form.controls.unit_id.setValue(null);
        }
      });

    effect(() => {
      if (!this.visible()) {
        return;
      }
      this.serverError.set(null);
      const editing = this.expense();
      if (editing) {
        this.selectedPropertyId.set(editing.property_id);
        this.form.reset({
          property_id: editing.property_id,
          unit_id: editing.unit_id ?? null,
          category: editing.category,
          expense_date: parseLocalDate(editing.expense_date),
          amount_brl: formatCentsToBrl(editing.amount_cents),
          description: editing.description,
        });
      } else {
        const defaultProp = this.properties()[0]?.id ?? '';
        this.selectedPropertyId.set(defaultProp);
        this.form.reset({
          property_id: defaultProp,
          unit_id: null,
          category: 'MAINTENANCE',
          expense_date: new Date(),
          amount_brl: '',
          description: '',
        });
      }
    });
  }

  protected formatAmount(): void {
    const cents = Math.max(0, parseBrlInputToCents(this.form.controls.amount_brl.value));
    this.form.controls.amount_brl.setValue(formatCentsToBrl(cents));
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: ExpenseRequest = {
      property_id: raw.property_id,
      unit_id: raw.unit_id || null,
      category: raw.category,
      description: raw.description.trim(),
      amount_cents: parseBrlInputToCents(raw.amount_brl),
      expense_date: formatIsoDateOnly(raw.expense_date),
    };

    this.saving.set(true);
    this.serverError.set(null);

    const editing = this.expense();
    const req$ = editing
      ? this.expensesService.updateExpense(editing.id, payload)
      : this.expensesService.createExpense(payload);

    req$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (saved) => {
        this.messageService.add({
          severity: 'success',
          summary: editing ? 'Despesa atualizada' : 'Despesa registrada',
          detail: `${saved.description} (${formatCentsToBrl(saved.amount_cents)})`,
        });
        this.saved.emit(saved);
        this.visibleChange.emit(false);
      },
      error: (err: unknown) => {
        this.serverError.set(parseProblemDetail(err));
      },
    });
  }
}
