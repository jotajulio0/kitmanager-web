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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import {
  EMPTY,
  Subject,
  distinctUntilChanged,
  finalize,
  map,
  merge,
  switchMap,
  timer,
} from 'rxjs';
import { PropertyRequest, PropertyResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { ViaCepLookupResult, ViaCepService } from '../../core/api/viacep.service';
import { digitsOnly } from '../../core/utils/document.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../core/utils/money.util';
import { KmBrlMoneyInputDirective } from '../../shared/directives/brl-money-input.directive';
import { PropertiesService } from './properties.service';

const BRAZILIAN_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
].map((uf) => ({ label: uf, value: uf }));

const BRAZILIAN_UF_SET = new Set(BRAZILIAN_UFS.map((uf) => uf.value));

export type CepLookupState = 'idle' | 'loading' | 'found' | 'not_found' | 'unavailable';

function formatCepMask(value: string): string {
  const digits = digitsOnly(value).slice(0, 8);
  if (digits.length > 5) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return digits;
}

@Component({
  selector: 'km-property-form-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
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
      line-height: 1.3;
    }
    .km-field__hint {
      font-size: 0.75rem;
      color: var(--km-text-muted);
      line-height: 1.3;
    }
    .km-field__hint--warning {
      color: var(--km-status-warning-text);
    }
    .km-cep-input-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }
    .km-cep-input-wrap__input {
      padding-right: 2.25rem;
    }
    .km-cep-input-wrap__spinner {
      position: absolute;
      right: 0.75rem;
      color: var(--km-text-muted);
      font-size: 0.875rem;
      pointer-events: none;
    }
    .km-inline-error {
      padding: 0.75rem 0.875rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-status-danger-border);
      background: var(--km-status-danger-bg);
      color: var(--km-status-danger-text);
      font-size: 0.8125rem;
    }
    .km-inline-error ul {
      margin: 0.35rem 0 0 1.25rem;
      padding: 0;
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
      [header]="dialogTitle()"
      [style]="{ width: '620px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
          @if (error.fieldErrors.length > 0) {
            <ul>
              @for (fe of error.fieldErrors; track fe.field + fe.message) {
                <li>{{ fe.message }}</li>
              }
            </ul>
          }
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-field">
          <label class="km-field__label" for="prop-name">Nome do imóvel *</label>
          <input
            id="prop-name"
            pInputText
            type="text"
            class="km-full"
            placeholder="Ex.: Residencial Flores, Casa Rua Central"
            formControlName="name"
          />
          @if (isInvalid('name')) {
            <small class="km-field__error">Informe entre 2 e 150 caracteres.</small>
          }
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="prop-zip">CEP *</label>
            <div class="km-cep-input-wrap">
              <input
                id="prop-zip"
                pInputText
                type="text"
                inputmode="numeric"
                maxlength="9"
                class="km-full km-numeric km-cep-input-wrap__input"
                placeholder="00000-000"
                formControlName="zip_code"
                (input)="onCepInput()"
              />
              @if (cepLookupState() === 'loading') {
                <i
                  class="pi pi-spin pi-spinner km-cep-input-wrap__spinner"
                  aria-hidden="true"
                ></i>
              }
            </div>
            @if (form.controls.zip_code.hasError('cepNotFound')) {
              <small class="km-field__error" role="alert">
                CEP não encontrado. Verifique o número informado.
              </small>
            } @else if (isInvalid('zip_code')) {
              <small class="km-field__error">Informe um CEP válido (8 dígitos).</small>
            } @else if (cepLookupState() === 'loading') {
              <small class="km-field__hint" aria-live="polite">Consultando CEP...</small>
            } @else if (cepLookupState() === 'unavailable') {
              <small class="km-field__hint km-field__hint--warning" aria-live="polite">
                Não foi possível consultar o CEP agora. Preencha cidade e UF manualmente.
              </small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="prop-state">UF *</label>
            <p-select
              inputId="prop-state"
              formControlName="state"
              [options]="ufOptions"
              optionLabel="label"
              optionValue="value"
              placeholder="Selecione"
              [fluid]="true"
              appendTo="body"
            />
            @if (isInvalid('state')) {
              <small class="km-field__error">Selecione o estado.</small>
            }
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="prop-street">Logradouro *</label>
            <input
              id="prop-street"
              pInputText
              type="text"
              class="km-full"
              placeholder="Rua, Avenida..."
              formControlName="street"
            />
            @if (isInvalid('street')) {
              <small class="km-field__error">Informe o logradouro.</small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="prop-number">Número *</label>
            <input
              id="prop-number"
              pInputText
              type="text"
              class="km-full"
              placeholder="123 ou S/N"
              formControlName="number"
            />
            @if (isInvalid('number')) {
              <small class="km-field__error">Informe o número.</small>
            }
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="prop-neighborhood">Bairro *</label>
            <input
              id="prop-neighborhood"
              pInputText
              type="text"
              class="km-full"
              formControlName="neighborhood"
            />
            @if (isInvalid('neighborhood')) {
              <small class="km-field__error">Informe o bairro.</small>
            }
          </div>

          <div class="km-field">
            <label class="km-field__label" for="prop-city">Cidade *</label>
            <input
              id="prop-city"
              pInputText
              type="text"
              class="km-full"
              formControlName="city"
            />
            @if (isInvalid('city')) {
              <small class="km-field__error">Informe a cidade.</small>
            }
          </div>
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="prop-complement">Complemento</label>
            <input
              id="prop-complement"
              pInputText
              type="text"
              class="km-full"
              placeholder="Opcional"
              formControlName="complement"
            />
          </div>

          <div class="km-field">
            <label class="km-field__label" for="prop-estimated-value">
              Valor estimado do imóvel (opcional — para ROI/Yield)
            </label>
            <input
              id="prop-estimated-value"
              pInputText
              type="text"
              inputmode="numeric"
              class="km-full km-numeric"
              placeholder="R$ 0,00"
              formControlName="estimated_value_brl"
              kmBrlMoneyInput
            />
            <small class="km-field__hint">
              Usado para calcular o Yield/ROI anualizado nos relatórios de rentabilidade.
            </small>
          </div>
        </div>

        <div class="km-field">
          <label class="km-field__label" for="prop-notes">Observações</label>
          <textarea
            id="prop-notes"
            pTextarea
            rows="3"
            class="km-full"
            placeholder="Regras internas, portaria, observações gerais..."
            formControlName="notes"
          ></textarea>
        </div>

        <div class="km-actions-row">
          <p-button
            type="button"
            severity="secondary"
            label="Cancelar"
            (onClick)="onVisibleChange(false)"
          />
          <p-button
            type="submit"
            [label]="property() ? 'Salvar alterações' : 'Criar imóvel'"
            icon="pi pi-check"
            [loading]="saving()"
            [disabled]="saving() || cepLookupState() === 'not_found'"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class PropertyFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly propertiesService = inject(PropertiesService);
  private readonly viaCepService = inject(ViaCepService);
  private readonly messageService = inject(MessageService);
  private readonly cepReset$ = new Subject<void>();

  readonly visible = input.required<boolean>();
  readonly property = input<PropertyResponse | null>(null);
  readonly visibleChange = output<boolean>();
  readonly saved = output<PropertyResponse>();

  protected readonly ufOptions = BRAZILIAN_UFS;
  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  readonly cepLookupState = signal<CepLookupState>('idle');

  protected readonly dialogTitle = computed(() =>
    this.property() ? 'Editar Imóvel' : 'Novo Imóvel'
  );

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    zip_code: ['', [Validators.required, Validators.pattern(/^\d{5}-?\d{3}$/)]],
    street: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    number: ['', [Validators.required, Validators.maxLength(30)]],
    complement: ['', [Validators.maxLength(120)]],
    neighborhood: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    city: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    state: ['SP', [Validators.required, Validators.minLength(2), Validators.maxLength(2)]],
    estimated_value_brl: [''],
    notes: ['', [Validators.maxLength(2000)]],
  });

  constructor() {
    merge(
      this.form.controls.zip_code.valueChanges.pipe(
        map((value) => ({ type: 'input' as const, digits: digitsOnly(value) }))
      ),
      this.cepReset$.pipe(map(() => ({ type: 'reset' as const, digits: '' })))
    )
      .pipe(
        distinctUntilChanged(
          (prev, curr) =>
            prev.type === 'input' && curr.type === 'input' && prev.digits === curr.digits
        ),
        switchMap((event) => {
          this.clearCepNotFoundError();
          this.cepLookupState.set('idle');

          if (event.type === 'reset' || event.digits.length !== 8) {
            return EMPTY;
          }

          return timer(300).pipe(
            switchMap(() => {
              this.cepLookupState.set('loading');
              return this.viaCepService.lookup(event.digits);
            })
          );
        }),
        takeUntilDestroyed()
      )
      .subscribe((result) => this.handleViaCepResult(result));

    effect(() => {
      const isOpen = this.visible();
      const editing = this.property();
      this.cepReset$.next();
      if (!isOpen) {
        return;
      }
      this.serverError.set(null);
      if (editing) {
        this.form.reset(
          {
            name: editing.name,
            zip_code: formatCepMask(editing.zip_code),
            street: editing.street,
            number: editing.number,
            complement: editing.complement ?? '',
            neighborhood: editing.neighborhood,
            city: editing.city,
            state: editing.state,
            estimated_value_brl:
              (editing.estimated_value_cents ?? 0) > 0
                ? formatCentsToBrl(editing.estimated_value_cents)
                : '',
            notes: editing.notes ?? '',
          },
          { emitEvent: false }
        );
      } else {
        this.form.reset(
          {
            name: '',
            zip_code: '',
            street: '',
            number: '',
            complement: '',
            neighborhood: '',
            city: '',
            state: 'SP',
            estimated_value_brl: '',
            notes: '',
          },
          { emitEvent: false }
        );
      }
    });
  }

  protected onCepInput(): void {
    const current = this.form.controls.zip_code.value;
    const masked = formatCepMask(current);
    if (masked !== current) {
      const digitsChanged = digitsOnly(masked) !== digitsOnly(current);
      this.form.controls.zip_code.setValue(masked, { emitEvent: digitsChanged });
    }
  }

  protected onVisibleChange(next: boolean): void {
    if (!next) {
      this.cepReset$.next();
    }
    this.visibleChange.emit(next);
  }

  protected isInvalid(name: keyof typeof this.form.controls): boolean {
    const ctrl = this.form.controls[name];
    return ctrl.invalid && (ctrl.touched || ctrl.dirty);
  }

  protected onSubmit(): void {
    if (this.form.invalid || this.form.controls.zip_code.hasError('cepNotFound')) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: PropertyRequest = {
      name: raw.name.trim(),
      zip_code: formatCepMask(raw.zip_code),
      street: raw.street.trim(),
      number: raw.number.trim(),
      complement: raw.complement.trim() || null,
      neighborhood: raw.neighborhood.trim(),
      city: raw.city.trim(),
      state: raw.state.trim().toUpperCase(),
      estimated_value_cents: Math.max(0, parseBrlInputToCents(raw.estimated_value_brl)),
      notes: raw.notes.trim() || null,
    };

    this.saving.set(true);
    this.serverError.set(null);

    const editing = this.property();
    const request$ = editing
      ? this.propertiesService.updateProperty(editing.id, payload)
      : this.propertiesService.createProperty(payload);

    request$.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (savedProp) => {
        this.messageService.add({
          severity: 'success',
          summary: editing ? 'Imóvel atualizado' : 'Imóvel criado',
          detail: `${savedProp.name} salvo com sucesso.`,
        });
        this.saved.emit(savedProp);
        this.visibleChange.emit(false);
      },
      error: (err: unknown) => {
        this.serverError.set(parseProblemDetail(err));
      },
    });
  }

  private handleViaCepResult(result: ViaCepLookupResult): void {
    switch (result.status) {
      case 'found': {
        this.clearCepNotFoundError();
        const { address } = result;
        const patch: Partial<{
          city: string;
          state: string;
          street: string;
          neighborhood: string;
        }> = {
          city: address.city,
        };

        if (BRAZILIAN_UF_SET.has(address.state)) {
          patch.state = address.state;
        }

        if (address.street) {
          patch.street = address.street;
        }

        if (address.neighborhood) {
          patch.neighborhood = address.neighborhood;
        }

        this.form.patchValue(patch);
        this.cepLookupState.set('found');
        break;
      }
      case 'not_found':
        this.setCepNotFoundError();
        this.cepLookupState.set('not_found');
        break;
      case 'unavailable':
        this.clearCepNotFoundError();
        this.cepLookupState.set('unavailable');
        break;
      case 'invalid_format':
        this.clearCepNotFoundError();
        this.cepLookupState.set('idle');
        break;
    }
  }

  private setCepNotFoundError(): void {
    const ctrl = this.form.controls.zip_code;
    const currentErrors = ctrl.errors ?? {};
    ctrl.setErrors({ ...currentErrors, cepNotFound: true });
    ctrl.markAsTouched();
    ctrl.markAsDirty();
  }

  private clearCepNotFoundError(): void {
    const ctrl = this.form.controls.zip_code;
    const currentErrors = ctrl.errors;
    if (!currentErrors || !('cepNotFound' in currentErrors)) {
      return;
    }
    const { cepNotFound: _, ...remainingErrors } = currentErrors;
    ctrl.setErrors(Object.keys(remainingErrors).length > 0 ? remainingErrors : null);
  }
}
