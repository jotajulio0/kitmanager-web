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
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import {
  CreateLeaseRequest,
  CreateLeaseResponse,
  GuaranteeType,
  PropertyResponse,
  ReadjustmentIndex,
  TenantResponse,
  UnitResponse,
} from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { formatIsoDateOnly } from '../../core/utils/download.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../shared/directives/brl-money-input.directive';
import { LeasesService } from './leases.service';

interface SelectOption<T> {
  label: string;
  value: T;
}

const READJUSTMENT_OPTIONS: SelectOption<ReadjustmentIndex>[] = [
  { label: 'IPCA (IBGE)', value: 'IPCA' },
  { label: 'IGP-M (FGV)', value: 'IGPM' },
  { label: 'INPC (IBGE)', value: 'INPC' },
  { label: 'Fixo (sem reajuste)', value: 'FIXED' },
];

const PRESET_CLAUSES: readonly { label: string; text: string }[] = [
  {
    label: '+ Sem animais',
    text: 'Não é permitida a permanência de animais de estimação nas dependências do imóvel sem autorização prévia e por escrito do locador.',
  },
  {
    label: '+ Proibida sublocação',
    text: 'Fica expressamente proibida a sublocação, cessão ou empréstimo total ou parcial do imóvel a terceiros sem anuência expressa do locador.',
  },
  {
    label: '+ Pintura na entrega',
    text: 'O locatário obriga-se a restituir o imóvel pintado na cor original e em perfeitas condições de uso ao término da locação.',
  },
  {
    label: '+ Silêncio 22h–08h',
    text: 'O locatário compromete-se a respeitar integralmente o horário de silêncio entre 22h00 e 08h00 e as normas internas de convivência.',
  },
];

const GUARANTEE_OPTIONS: SelectOption<GuaranteeType>[] = [
  { label: 'Caução', value: 'DEPOSIT' },
  { label: 'Fiador', value: 'GUARANTOR' },
  { label: 'Seguro Fiança', value: 'INSURANCE' },
  { label: 'Sem garantia', value: 'NONE' },
];

function positiveCentsValidator(control: AbstractControl): ValidationErrors | null {
  const cents = parseBrlInputToCents(typeof control.value === 'string' ? control.value : '');
  return cents > 0 ? null : { minCents: true };
}

@Component({
  selector: 'km-create-lease-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    CheckboxModule,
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
      header="Novo Contrato de Locação"
      [style]="{ width: '660px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="lease-property">Empreendimento *</label>
            <p-select
              inputId="lease-property"
              formControlName="property_id"
              [options]="propertyOptions()"
              optionLabel="label"
              optionValue="value"
              placeholder="Selecione o empreendimento"
              [fluid]="true"
              appendTo="body"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="lease-unit">Unidade disponível *</label>
            <p-select
              inputId="lease-unit"
              formControlName="unit_id"
              [options]="availableUnitOptions()"
              optionLabel="label"
              optionValue="value"
              [placeholder]="
                selectedPropertyId()
                  ? availableUnitOptions().length > 0
                    ? 'Selecione a unidade'
                    : 'Nenhuma unidade disponível'
                  : 'Escolha um empreendimento primeiro'
              "
              [fluid]="true"
              appendTo="body"
            />
            @if (isInvalid('unit_id')) {
              <small class="km-field__error">Selecione uma unidade disponível.</small>
            }
          </div>
        </div>

        <div class="km-field">
          <label class="km-field__label" for="lease-tenant">Inquilino *</label>
          <p-select
            inputId="lease-tenant"
            formControlName="tenant_id"
            [options]="tenantOptions()"
            optionLabel="label"
            optionValue="value"
            [filter]="true"
            filterPlaceholder="Buscar inquilino por nome ou CPF..."
            placeholder="Selecione o inquilino"
            [fluid]="true"
            appendTo="body"
          />
          @if (isInvalid('tenant_id')) {
            <small class="km-field__error">Selecione o inquilino.</small>
          }
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="lease-start">Data de início *</label>
            <p-datepicker
              inputId="lease-start"
              formControlName="start_date"
              dateFormat="dd/mm/yy"
              [showIcon]="true"
              [fluid]="true"
              appendTo="body"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="lease-end">Data de término *</label>
            <p-datepicker
              inputId="lease-end"
              formControlName="end_date"
              dateFormat="dd/mm/yy"
              [showIcon]="true"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="lease-rent">Aluguel mensal (R$) *</label>
            <input
              id="lease-rent"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 1.200,00"
              formControlName="rent_brl"
              kmBrlMoneyInput
            />
            @if (isInvalid('rent_brl')) {
              <small class="km-field__error">Informe um valor de aluguel válido.</small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="lease-condo">Condomínio (R$)</label>
            <input
              id="lease-condo"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 0,00"
              formControlName="condo_brl"
              kmBrlMoneyInput
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="lease-iptu">IPTU mensal (R$)</label>
            <input
              id="lease-iptu"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 0,00"
              formControlName="iptu_brl"
              kmBrlMoneyInput
            />
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="lease-due-day">Dia de vencimento (1–28) *</label>
            <input
              id="lease-due-day"
              pInputText
              type="number"
              min="1"
              max="28"
              class="km-full km-numeric"
              formControlName="due_day"
            />
            @if (isInvalid('due_day')) {
              <small class="km-field__error">Informe um dia entre 1 e 28.</small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="lease-index">Índice de reajuste *</label>
            <p-select
              inputId="lease-index"
              formControlName="readjustment_index"
              [options]="readjustmentOptions"
              optionLabel="label"
              optionValue="value"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="lease-guarantee">Garantia *</label>
            <p-select
              inputId="lease-guarantee"
              formControlName="guarantee_type"
              [options]="guaranteeOptions"
              optionLabel="label"
              optionValue="value"
              [fluid]="true"
              appendTo="body"
            />
          </div>

          @if (selectedGuarantee() === 'DEPOSIT') {
            <div class="km-field">
              <label class="km-field__label" for="lease-deposit">Valor da caução (R$) *</label>
              <input
                id="lease-deposit"
                pInputText
                type="text"
                inputmode="numeric"
                class="km-full km-numeric"
                placeholder="R$ 0,00"
                formControlName="deposit_brl"
                kmBrlMoneyInput
              />
            </div>
          }
        </div>

        @if (selectedGuarantee() === 'DEPOSIT') {
          <div class="km-field km-field--inline">
            <p-checkbox
              inputId="lease-gen-deposit"
              [binary]="true"
              formControlName="generate_deposit_invoice"
            />
            <label class="km-field__label" for="lease-gen-deposit">
              Gerar fatura avulsa da caução automaticamente
            </label>
          </div>
        }

        <div class="km-field">
          <label class="km-field__label" for="lease-clauses">Cláusulas adicionais (impressas no PDF)</label>
          <div style="display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.3rem">
            @for (chip of presetClauses; track chip.label) {
              <p-button
                type="button"
                severity="secondary"
                [outlined]="true"
                size="small"
                [label]="chip.label"
                (onClick)="appendClause(chip.text)"
              />
            }
          </div>
          <textarea
            id="lease-clauses"
            pTextarea
            rows="3"
            class="km-full"
            placeholder="Insira cláusulas específicas ou clique nos atalhos acima..."
            formControlName="additional_clauses"
          ></textarea>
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
            label="Criar contrato"
            icon="pi pi-check"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class CreateLeaseDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly leasesService = inject(LeasesService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input.required<boolean>();
  readonly properties = input.required<readonly PropertyResponse[]>();
  readonly units = input.required<readonly UnitResponse[]>();
  readonly tenants = input.required<readonly TenantResponse[]>();
  readonly visibleChange = output<boolean>();
  readonly created = output<CreateLeaseResponse>();

  protected readonly readjustmentOptions = READJUSTMENT_OPTIONS;
  protected readonly guaranteeOptions = GUARANTEE_OPTIONS;
  protected readonly presetClauses = PRESET_CLAUSES;
  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly selectedPropertyId = signal<string>('');
  protected readonly selectedGuarantee = signal<GuaranteeType>('DEPOSIT');

  protected readonly propertyOptions = computed(() =>
    this.properties().map((p) => ({ label: p.name, value: p.id }))
  );

  protected readonly availableUnitOptions = computed(() => {
    const propId = this.selectedPropertyId();
    return this.units()
      .filter((u) => u.status === 'AVAILABLE' && (!propId || u.property_id === propId))
      .map((u) => ({
        label: `${u.identifier} · ${formatCentsToBrl(u.base_rent_cents)}`,
        value: u.id,
      }));
  });

  protected readonly tenantOptions = computed(() =>
    this.tenants()
      .filter((t) => !t.anonymized_at)
      .map((t) => ({
        label: `${t.full_name} (${t.cpf})`,
        value: t.id,
      }))
  );

  protected readonly form = this.fb.nonNullable.group({
    property_id: [''],
    unit_id: ['', [Validators.required]],
    tenant_id: ['', [Validators.required]],
    start_date: [new Date(), [Validators.required]],
    end_date: [new Date(new Date().setFullYear(new Date().getFullYear() + 1)), [Validators.required]],
    due_day: [5, [Validators.required, Validators.min(1), Validators.max(28)]],
    rent_brl: ['', [Validators.required, positiveCentsValidator]],
    condo_brl: ['R$ 0,00'],
    iptu_brl: ['R$ 0,00'],
    readjustment_index: ['IPCA' as ReadjustmentIndex, [Validators.required]],
    guarantee_type: ['DEPOSIT' as GuaranteeType, [Validators.required]],
    deposit_brl: ['R$ 0,00'],
    generate_deposit_invoice: [false],
    additional_clauses: [''],
  });

  constructor() {
    this.form.controls.property_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((propId) => {
        this.selectedPropertyId.set(propId);
        this.form.controls.unit_id.setValue('');
      });

    this.form.controls.unit_id.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((unitId) => {
        const unit = this.units().find((u) => u.id === unitId);
        if (unit) {
          this.form.controls.rent_brl.setValue(formatCentsToBrl(unit.base_rent_cents));
          this.form.controls.condo_brl.setValue(formatCentsToBrl(unit.condo_fee_cents));
          if (this.selectedGuarantee() === 'DEPOSIT') {
            this.form.controls.deposit_brl.setValue(formatCentsToBrl(unit.base_rent_cents));
          }
        }
      });

    this.form.controls.guarantee_type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((guarantee) => {
        this.selectedGuarantee.set(guarantee);
      });

    effect(() => {
      if (!this.visible()) {
        return;
      }
      const start = new Date();
      const end = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate());
      const defaultProp = this.properties()[0]?.id ?? '';
      this.serverError.set(null);
      this.selectedPropertyId.set(defaultProp);
      this.selectedGuarantee.set('DEPOSIT');
      this.form.reset({
        property_id: defaultProp,
        unit_id: '',
        tenant_id: '',
        start_date: start,
        end_date: end,
        due_day: 5,
        rent_brl: '',
        condo_brl: 'R$ 0,00',
        readjustment_index: 'IPCA',
        guarantee_type: 'DEPOSIT',
        deposit_brl: 'R$ 0,00',
        generate_deposit_invoice: false,
      });
    });
  }

  protected formatMoneyField(name: 'rent_brl' | 'condo_brl' | 'deposit_brl'): void {
    const cents = Math.max(0, parseBrlInputToCents(this.form.controls[name].value));
    this.form.controls[name].setValue(formatCentsToBrl(cents));
  }

  protected isInvalid(name: keyof typeof this.form.controls): boolean {
    const ctrl = this.form.controls[name];
    return ctrl.invalid && (ctrl.touched || ctrl.dirty);
  }

  protected appendClause(clauseText: string): void {
    const current = this.form.controls.additional_clauses.value.trim();
    const next = current ? `${current}\n${clauseText}` : clauseText;
    this.form.controls.additional_clauses.setValue(next);
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const isDeposit = raw.guarantee_type === 'DEPOSIT';

    const payload: CreateLeaseRequest = {
      unit_id: raw.unit_id,
      tenant_id: raw.tenant_id,
      start_date: formatIsoDateOnly(raw.start_date),
      end_date: formatIsoDateOnly(raw.end_date),
      due_day: Math.trunc(Number(raw.due_day)),
      rent_amount_cents: parseBrlInputToCents(raw.rent_brl),
      condo_fee_cents: Math.max(0, parseBrlInputToCents(raw.condo_brl)),
      iptu_fee_cents: Math.max(0, parseBrlInputToCents(raw.iptu_brl)),
      readjustment_index: raw.readjustment_index,
      guarantee_type: raw.guarantee_type,
      deposit_amount_cents: isDeposit ? Math.max(0, parseBrlInputToCents(raw.deposit_brl)) : 0,
      generate_deposit_invoice: isDeposit && raw.generate_deposit_invoice,
      additional_clauses: raw.additional_clauses.trim() ? raw.additional_clauses.trim() : null,
    };

    this.saving.set(true);
    this.serverError.set(null);

    this.leasesService
      .createLease(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (response) => {
          this.messageService.add({
            severity: 'success',
            summary: 'Contrato criado',
            detail: 'A unidade foi marcada como ocupada automaticamente.',
          });
          this.created.emit(response);
          this.visibleChange.emit(false);
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          if (problem.status === 409) {
            this.serverError.set({
              ...problem,
              title: 'Unidade indisponível',
              detail:
                'Esta unidade já possui um contrato ativo ou foi alugada simultaneamente. Atualize a lista e selecione outra unidade.',
            });
          } else {
            this.serverError.set(problem);
          }
        },
      });
  }
}
