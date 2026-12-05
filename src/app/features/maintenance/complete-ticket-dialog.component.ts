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
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { finalize } from 'rxjs';
import { TicketResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { formatIsoDateOnly } from '../../core/utils/download.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../shared/directives/brl-money-input.directive';
import { MaintenanceService } from './maintenance.service';

@Component({
  selector: 'km-complete-ticket-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
    DatePickerModule,
    DialogModule,
    InputTextModule,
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
    .km-field--inline {
      flex-direction: row;
      align-items: center;
      gap: 0.5rem;
    }
    .km-field__label {
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--km-text-primary);
    }
    .km-info-box {
      padding: 0.75rem 0.875rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-status-info-border);
      background: var(--km-status-info-bg);
      color: var(--km-status-info-text);
      font-size: 0.8125rem;
      line-height: 1.45;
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
      header="Concluir Chamado de Manutenção"
      [style]="{ width: '500px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="comp-cost">Custo final (R$)</label>
            <input
              id="comp-cost"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 0,00"
              formControlName="cost_brl"
              kmBrlMoneyInput
              (input)="syncCostSignal()"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="comp-date">Data da despesa</label>
            <p-datepicker
              inputId="comp-date"
              formControlName="expense_date"
              dateFormat="dd/mm/yy"
              [showIcon]="true"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        </div>

        <div class="km-info-box">
          @if (parsedCostCents() > 0) {
            Ao informar um custo maior que <strong>R$ 0,00</strong>, uma despesa na categoria
            <strong>Manutenção</strong> será registrada automaticamente no Financeiro vinculada a
            este chamado.
          } @else {
            Informando <strong>R$ 0,00</strong>, o chamado será concluído sem criar lançamento em
            Despesas.
          }
        </div>

        @if (parsedCostCents() > 0) {
          <div class="km-field">
            <label class="km-field__label" for="comp-desc">Descrição da despesa (opcional)</label>
            <input
              id="comp-desc"
              pInputText
              type="text"
              class="km-full"
              placeholder="Padrão: título do chamado"
              formControlName="expense_description"
            />
          </div>
        }

        @if (ticket()?.unit_id) {
          <div class="km-field km-field--inline">
            <p-checkbox inputId="comp-release" [binary]="true" formControlName="release_unit" />
            <label class="km-field__label" for="comp-release">
              Liberar unidade em manutenção de volta para "Disponível"
            </label>
          </div>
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
            label="Concluir chamado"
            icon="pi pi-check-circle"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class CompleteTicketDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly maintenanceService = inject(MaintenanceService);
  private readonly messageService = inject(MessageService);

  readonly visible = input.required<boolean>();
  readonly ticket = input<TicketResponse | null>(null);
  readonly visibleChange = output<boolean>();
  readonly completed = output<TicketResponse>();

  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly costBrlValue = signal('R$ 0,00');

  protected readonly parsedCostCents = computed(() =>
    Math.max(0, parseBrlInputToCents(this.costBrlValue()))
  );

  protected readonly form = this.fb.nonNullable.group({
    cost_brl: ['R$ 0,00'],
    expense_date: [new Date()],
    expense_description: [''],
    release_unit: [true],
  });

  constructor() {
    effect(() => {
      if (!this.visible()) {
        return;
      }
      const current = this.ticket();
      const initialFormatted = formatCentsToBrl(current?.cost_cents ?? 0);
      this.serverError.set(null);
      this.costBrlValue.set(initialFormatted);
      this.form.reset({
        cost_brl: initialFormatted,
        expense_date: new Date(),
        expense_description: current ? `Manutenção: ${current.title}` : '',
        release_unit: true,
      });
    });
  }

  protected syncCostSignal(): void {
    this.costBrlValue.set(this.form.controls.cost_brl.value);
  }

  protected formatCost(): void {
    const formatted = formatCentsToBrl(Math.max(0, parseBrlInputToCents(this.form.controls.cost_brl.value)));
    this.form.controls.cost_brl.setValue(formatted);
    this.costBrlValue.set(formatted);
  }

  protected onSubmit(): void {
    const current = this.ticket();
    if (!current) {
      return;
    }

    const raw = this.form.getRawValue();
    const costCents = Math.max(0, parseBrlInputToCents(raw.cost_brl));

    this.saving.set(true);
    this.serverError.set(null);

    this.maintenanceService
      .completeTicket(current.id, {
        cost_cents: costCents,
        expense_date: costCents > 0 ? formatIsoDateOnly(raw.expense_date) : null,
        expense_description: costCents > 0 ? raw.expense_description.trim() || null : null,
        release_unit: raw.release_unit,
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (updated) => {
          this.messageService.add({
            severity: 'success',
            summary: 'Chamado concluído',
            detail: updated.expense_id
              ? 'Chamado finalizado e despesa de manutenção registrada no Financeiro.'
              : 'Chamado finalizado com sucesso.',
          });
          this.completed.emit(updated);
          this.visibleChange.emit(false);
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }
}
