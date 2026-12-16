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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import {
  CreateTicketRequest,
  PropertyResponse,
  TicketPriority,
  TicketResponse,
  UnitResponse,
  UpdateTicketRequest,
} from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../shared/directives/brl-money-input.directive';
import { MaintenanceService } from './maintenance.service';

const PRIORITY_OPTIONS: { label: string; value: TicketPriority }[] = [
  { label: 'Baixa', value: 'LOW' },
  { label: 'Média', value: 'MEDIUM' },
  { label: 'Alta', value: 'HIGH' },
  { label: 'Urgente', value: 'URGENT' },
];

@Component({
  selector: 'km-ticket-form-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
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
      [header]="ticket() ? 'Editar Chamado' : 'Novo Chamado de Manutenção'"
      [style]="{ width: '580px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-field">
          <label class="km-field__label" for="ticket-title">Título *</label>
          <input
            id="ticket-title"
            pInputText
            type="text"
            class="km-full"
            placeholder="Ex.: Vazamento no chuveiro da Unidade 04"
            formControlName="title"
          />
          @if (form.controls.title.invalid && form.controls.title.touched) {
            <small class="km-field__error">Informe entre 3 e 150 caracteres.</small>
          }
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="ticket-prop">Empreendimento *</label>
            <p-select
              inputId="ticket-prop"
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
            <label class="km-field__label" for="ticket-unit">Unidade (opcional)</label>
            <p-select
              inputId="ticket-unit"
              formControlName="unit_id"
              [options]="unitOptions()"
              optionLabel="label"
              optionValue="value"
              placeholder="Área comum"
              [showClear]="true"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="ticket-priority">Prioridade *</label>
            <p-select
              inputId="ticket-priority"
              formControlName="priority"
              [options]="priorityOptions"
              optionLabel="label"
              optionValue="value"
              [fluid]="true"
              appendTo="body"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="ticket-cost">Custo estimado (R$)</label>
            <input
              id="ticket-cost"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 0,00"
              formControlName="cost_brl"
              kmBrlMoneyInput
            />
          </div>
        </div>

        <div class="km-field">
          <label class="km-field__label" for="ticket-desc">Descrição *</label>
          <textarea
            id="ticket-desc"
            pTextarea
            rows="4"
            class="km-full"
            placeholder="Descreva o problema, local exato e urgência..."
            formControlName="description"
          ></textarea>
          @if (form.controls.description.invalid && form.controls.description.touched) {
            <small class="km-field__error">Informe ao menos 3 caracteres.</small>
          }
        </div>

        @if (!ticket() && selectedUnitId()) {
          <div class="km-field km-field--inline">
            <p-checkbox
              inputId="ticket-set-maint"
              [binary]="true"
              formControlName="set_unit_maintenance"
            />
            <label class="km-field__label" for="ticket-set-maint">
              Colocar unidade disponível em status "Manutenção"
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
            [label]="ticket() ? 'Salvar chamado' : 'Abrir chamado'"
            icon="pi pi-check"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class TicketFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly maintenanceService = inject(MaintenanceService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input.required<boolean>();
  readonly ticket = input<TicketResponse | null>(null);
  readonly properties = input.required<readonly PropertyResponse[]>();
  readonly units = input.required<readonly UnitResponse[]>();
  readonly visibleChange = output<boolean>();
  readonly saved = output<TicketResponse>();

  protected readonly priorityOptions = PRIORITY_OPTIONS;
  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly selectedPropertyId = signal<string>('');
  protected readonly selectedUnitId = signal<string | null>(null);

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
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    property_id: ['', [Validators.required]],
    unit_id: ['' as string | null],
    priority: ['MEDIUM' as TicketPriority, [Validators.required]],
    cost_brl: ['R$ 0,00'],
    description: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(2000)]],
    set_unit_maintenance: [false],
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

    this.form.controls.unit_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((unitId) => this.selectedUnitId.set(unitId || null));

    effect(() => {
      if (!this.visible()) {
        return;
      }
      this.serverError.set(null);
      const editing = this.ticket();
      if (editing) {
        this.selectedPropertyId.set(editing.property_id);
        this.selectedUnitId.set(editing.unit_id ?? null);
        this.form.reset({
          title: editing.title,
          property_id: editing.property_id,
          unit_id: editing.unit_id ?? null,
          priority: editing.priority,
          cost_brl: formatCentsToBrl(editing.cost_cents),
          description: editing.description,
          set_unit_maintenance: false,
        });
      } else {
        const defaultProp = this.properties()[0]?.id ?? '';
        this.selectedPropertyId.set(defaultProp);
        this.selectedUnitId.set(null);
        this.form.reset({
          title: '',
          property_id: defaultProp,
          unit_id: null,
          priority: 'MEDIUM',
          cost_brl: 'R$ 0,00',
          description: '',
          set_unit_maintenance: false,
        });
      }
    });
  }

  protected formatCost(): void {
    const cents = Math.max(0, parseBrlInputToCents(this.form.controls.cost_brl.value));
    this.form.controls.cost_brl.setValue(formatCentsToBrl(cents));
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const costCents = Math.max(0, parseBrlInputToCents(raw.cost_brl));
    const editing = this.ticket();

    this.saving.set(true);
    this.serverError.set(null);

    const request$ = editing
      ? this.maintenanceService.updateTicket(editing.id, {
          property_id: raw.property_id,
          unit_id: raw.unit_id || null,
          title: raw.title.trim(),
          description: raw.description.trim(),
          priority: raw.priority,
          status:
            editing.status === 'IN_PROGRESS' || editing.status === 'CANCELED'
              ? editing.status
              : 'OPEN',
          cost_cents: costCents,
        } satisfies UpdateTicketRequest)
      : this.maintenanceService.createTicket({
          property_id: raw.property_id,
          unit_id: raw.unit_id || null,
          title: raw.title.trim(),
          description: raw.description.trim(),
          priority: raw.priority,
          cost_cents: costCents,
          set_unit_maintenance: raw.unit_id ? raw.set_unit_maintenance : null,
        } satisfies CreateTicketRequest);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (savedTicket) => {
        this.messageService.add({
          severity: 'success',
          summary: editing ? 'Chamado atualizado' : 'Chamado aberto',
          detail: savedTicket.title,
        });
        this.saved.emit(savedTicket);
        this.visibleChange.emit(false);
      },
      error: (err: unknown) => {
        this.serverError.set(parseProblemDetail(err));
      },
    });
  }
}
