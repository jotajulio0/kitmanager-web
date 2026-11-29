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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import { PropertyRequest, PropertyResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { digitsOnly } from '../../core/utils/document.util';
import { PropertiesService } from './properties.service';

const BRAZILIAN_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
].map((uf) => ({ label: uf, value: uf }));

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
          <label class="km-field__label" for="prop-name">Nome do empreendimento *</label>
          <input
            id="prop-name"
            pInputText
            type="text"
            class="km-full"
            placeholder="Ex.: Residencial Flores — Bloco A"
            formControlName="name"
          />
          @if (isInvalid('name')) {
            <small class="km-field__error">Informe entre 2 e 150 caracteres.</small>
          }
        </div>

        <div class="km-form-grid">
          <div class="km-field">
            <label class="km-field__label" for="prop-zip">CEP *</label>
            <input
              id="prop-zip"
              pInputText
              type="text"
              inputmode="numeric"
              maxlength="9"
              class="km-full km-numeric"
              placeholder="00000-000"
              formControlName="zip_code"
              (input)="onCepInput()"
            />
            @if (isInvalid('zip_code')) {
              <small class="km-field__error">Informe um CEP válido (8 dígitos).</small>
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
            [label]="property() ? 'Salvar alterações' : 'Criar empreendimento'"
            icon="pi pi-check"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class PropertyFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly propertiesService = inject(PropertiesService);
  private readonly messageService = inject(MessageService);

  readonly visible = input.required<boolean>();
  readonly property = input<PropertyResponse | null>(null);
  readonly visibleChange = output<boolean>();
  readonly saved = output<PropertyResponse>();

  protected readonly ufOptions = BRAZILIAN_UFS;
  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected readonly dialogTitle = computed(() =>
    this.property() ? 'Editar Empreendimento' : 'Novo Empreendimento'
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
    notes: ['', [Validators.maxLength(2000)]],
  });

  constructor() {
    effect(() => {
      const isOpen = this.visible();
      const editing = this.property();
      if (!isOpen) {
        return;
      }
      this.serverError.set(null);
      if (editing) {
        this.form.reset({
          name: editing.name,
          zip_code: formatCepMask(editing.zip_code),
          street: editing.street,
          number: editing.number,
          complement: editing.complement ?? '',
          neighborhood: editing.neighborhood,
          city: editing.city,
          state: editing.state,
          notes: editing.notes ?? '',
        });
      } else {
        this.form.reset({
          name: '',
          zip_code: '',
          street: '',
          number: '',
          complement: '',
          neighborhood: '',
          city: '',
          state: 'SP',
          notes: '',
        });
      }
    });
  }

  protected onCepInput(): void {
    const masked = formatCepMask(this.form.controls.zip_code.value);
    if (masked !== this.form.controls.zip_code.value) {
      this.form.controls.zip_code.setValue(masked, { emitEvent: false });
    }
  }

  protected onVisibleChange(next: boolean): void {
    this.visibleChange.emit(next);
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
    const payload: PropertyRequest = {
      name: raw.name.trim(),
      zip_code: formatCepMask(raw.zip_code),
      street: raw.street.trim(),
      number: raw.number.trim(),
      complement: raw.complement.trim() || null,
      neighborhood: raw.neighborhood.trim(),
      city: raw.city.trim(),
      state: raw.state.trim().toUpperCase(),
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
          summary: editing ? 'Empreendimento atualizado' : 'Empreendimento criado',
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
}
