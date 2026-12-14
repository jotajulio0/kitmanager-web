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
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { finalize } from 'rxjs';
import {
  CreateUnitRequest,
  UnitResponse,
  UnitStatus,
  UpdateUnitRequest,
} from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../shared/directives/brl-money-input.directive';
import { PropertiesService } from './properties.service';

interface StatusOption {
  label: string;
  value: UnitStatus;
}

const UNIT_STATUS_OPTIONS: StatusOption[] = [
  { label: 'Disponível', value: 'AVAILABLE' },
  { label: 'Ocupada', value: 'OCCUPIED' },
  { label: 'Aviso prévio', value: 'NOTICE_PERIOD' },
  { label: 'Manutenção', value: 'MAINTENANCE' },
  { label: 'Reservada', value: 'RESERVED' },
];

function positiveCentsValidator(control: AbstractControl): ValidationErrors | null {
  const cents = parseBrlInputToCents(typeof control.value === 'string' ? control.value : '');
  return cents > 0 ? null : { minCents: true };
}

@Component({
  selector: 'km-unit-form-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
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
    .km-field__hint {
      font-size: 0.75rem;
      color: var(--km-text-muted);
      line-height: 1.3;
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
            <label class="km-field__label" for="unit-identifier">Identificação *</label>
            <input
              id="unit-identifier"
              pInputText
              type="text"
              class="km-full"
              placeholder="Ex.: Apto 204, Casa B, Kitnet 01"
              formControlName="identifier"
            />
            @if (isInvalid('identifier')) {
              <small class="km-field__error">Informe o identificador da unidade.</small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="unit-area">Área (m²) *</label>
            <input
              id="unit-area"
              pInputText
              type="number"
              step="0.5"
              min="1"
              class="km-full km-numeric"
              placeholder="28"
              formControlName="area_sqm"
            />
            @if (isInvalid('area_sqm')) {
              <small class="km-field__error">Informe uma área maior que zero.</small>
            }
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="unit-rent">Aluguel base (R$) *</label>
            <input
              id="unit-rent"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 1.200,00"
              formControlName="base_rent_brl"
              kmBrlMoneyInput
            />
            @if (isInvalid('base_rent_brl')) {
              <small class="km-field__error">Informe um valor de aluguel válido.</small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="unit-condo">Condomínio (R$)</label>
            <input
              id="unit-condo"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 0,00"
              formControlName="condo_fee_brl"
              kmBrlMoneyInput
            />
          </div>
        </div>

        <div class="km-field">
          <label class="km-field__label" for="unit-estimated-value">
            Valor estimado da unidade (opcional)
          </label>
          <input
            id="unit-estimated-value"
            pInputText
            type="text"
            inputmode="numeric"
            class="km-full km-numeric"
            placeholder="R$ 0,00"
            formControlName="estimated_value_brl"
            kmBrlMoneyInput
          />
          <small class="km-field__hint">
            Opcional. Utilizado para calcular o ROI/Yield individual desta unidade.
          </small>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="unit-water">Medidor de água</label>
            <input
              id="unit-water"
              pInputText
              type="text"
              class="km-full"
              placeholder="Opcional"
              formControlName="water_meter_code"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="unit-energy">Medidor de energia</label>
            <input
              id="unit-energy"
              pInputText
              type="text"
              class="km-full"
              placeholder="Opcional"
              formControlName="electricity_meter_code"
            />
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="unit-status">Status *</label>
            <p-select
              inputId="unit-status"
              formControlName="status"
              [options]="statusOptions"
              optionLabel="label"
              optionValue="value"
              [fluid]="true"
              appendTo="body"
            />
          </div>

          <div class="km-field km-field--inline">
            <p-checkbox inputId="unit-furnished" [binary]="true" formControlName="is_furnished" />
            <label class="km-field__label" for="unit-furnished">Unidade mobiliada</label>
          </div>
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
            [label]="unit() ? 'Salvar unidade' : 'Criar unidade'"
            icon="pi pi-check"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class UnitFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly propertiesService = inject(PropertiesService);
  private readonly messageService = inject(MessageService);

  readonly visible = input.required<boolean>();
  readonly propertyId = input<string | null>(null);
  readonly unit = input<UnitResponse | null>(null);
  readonly visibleChange = output<boolean>();
  readonly saved = output<UnitResponse>();

  protected readonly statusOptions = UNIT_STATUS_OPTIONS;
  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected readonly dialogTitle = computed(() =>
    this.unit() ? 'Editar Unidade' : 'Nova Unidade',
  );

  protected readonly form = this.fb.nonNullable.group({
    identifier: ['', [Validators.required, Validators.maxLength(80)]],
    area_sqm: [25, [Validators.required, Validators.min(1), Validators.max(999999.99)]],
    is_furnished: [false],
    base_rent_brl: ['R$ 0,00', [Validators.required, positiveCentsValidator]],
    condo_fee_brl: ['R$ 0,00'],
    estimated_value_brl: [''],
    water_meter_code: ['', [Validators.maxLength(80)]],
    electricity_meter_code: ['', [Validators.maxLength(80)]],
    status: ['AVAILABLE' as UnitStatus, [Validators.required]],
  });

  constructor() {
    effect(() => {
      if (!this.visible()) {
        return;
      }
      this.serverError.set(null);
      const editing = this.unit();
      if (editing) {
        this.form.reset({
          identifier: editing.identifier,
          area_sqm: editing.area_sqm,
          is_furnished: editing.is_furnished,
          base_rent_brl: formatCentsToBrl(editing.base_rent_cents),
          condo_fee_brl: formatCentsToBrl(editing.condo_fee_cents),
          estimated_value_brl:
            (editing.estimated_value_cents ?? 0) > 0
              ? formatCentsToBrl(editing.estimated_value_cents)
              : '',
          water_meter_code: editing.water_meter_code ?? '',
          electricity_meter_code: editing.electricity_meter_code ?? '',
          status: editing.status,
        });
      } else {
        this.form.reset({
          identifier: '',
          area_sqm: 25,
          is_furnished: false,
          base_rent_brl: '',
          condo_fee_brl: 'R$ 0,00',
          estimated_value_brl: '',
          water_meter_code: '',
          electricity_meter_code: '',
          status: 'AVAILABLE',
        });
      }
    });
  }

  protected formatMoneyField(controlName: 'base_rent_brl' | 'condo_fee_brl'): void {
    const cents = Math.max(0, parseBrlInputToCents(this.form.controls[controlName].value));
    this.form.controls[controlName].setValue(formatCentsToBrl(cents));
  }

  protected isInvalid(name: keyof typeof this.form.controls): boolean {
    const ctrl = this.form.controls[name];
    return ctrl.invalid && (ctrl.touched || ctrl.dirty);
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const baseRentCents = parseBrlInputToCents(raw.base_rent_brl);
    const condoFeeCents = Math.max(0, parseBrlInputToCents(raw.condo_fee_brl));
    const estimatedValueCents = Math.max(0, parseBrlInputToCents(raw.estimated_value_brl));

    const editing = this.unit();
    const targetPropertyId = this.propertyId();

    if (!editing && !targetPropertyId) {
      return;
    }

    this.saving.set(true);
    this.serverError.set(null);

    const request$ = editing
      ? this.propertiesService.updateUnit(editing.id, {
          identifier: raw.identifier.trim(),
          area_sqm: Number(raw.area_sqm),
          is_furnished: raw.is_furnished,
          base_rent_cents: baseRentCents,
          condo_fee_cents: condoFeeCents,
          estimated_value_cents: estimatedValueCents,
          water_meter_code: raw.water_meter_code.trim() || null,
          electricity_meter_code: raw.electricity_meter_code.trim() || null,
          status: raw.status,
        } satisfies UpdateUnitRequest)
      : this.propertiesService.createUnit(targetPropertyId!, {
          identifier: raw.identifier.trim(),
          area_sqm: Number(raw.area_sqm),
          is_furnished: raw.is_furnished,
          base_rent_cents: baseRentCents,
          condo_fee_cents: condoFeeCents,
          estimated_value_cents: estimatedValueCents,
          water_meter_code: raw.water_meter_code.trim() || null,
          electricity_meter_code: raw.electricity_meter_code.trim() || null,
          status: raw.status,
        } satisfies CreateUnitRequest);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (savedUnit) => {
        this.messageService.add({
          severity: 'success',
          summary: editing ? 'Unidade atualizada' : 'Unidade cadastrada',
          detail: `${savedUnit.identifier} salva com sucesso.`,
        });
        this.saved.emit(savedUnit);
        this.visibleChange.emit(false);
      },
      error: (err: unknown) => {
        this.serverError.set(parseProblemDetail(err));
      },
    });
  }
}
