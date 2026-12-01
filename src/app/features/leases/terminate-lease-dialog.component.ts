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
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { finalize } from 'rxjs';
import { LeaseResponse, TerminateLeaseResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { formatIsoDateOnly } from '../../core/utils/download.util';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { LeasesService, calculateProRataPreview } from './leases.service';

@Component({
  selector: 'km-terminate-lease-dialog',
  imports: [
    ReactiveFormsModule,
    ButtonModule,
    DatePickerModule,
    DialogModule,
    TextareaModule,
    CentsToBrlPipe,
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
    .km-prorata-box {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 0.875rem 1rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-border-subtle);
      background: var(--km-bg-canvas);
      font-size: 0.8125rem;
    }
    .km-prorata-row {
      display: flex;
      justify-content: space-between;
      gap: 0.5rem;
    }
    .km-prorata-total {
      padding-top: 0.45rem;
      border-top: 1px solid var(--km-border-subtle);
      font-weight: 700;
      color: var(--km-text-primary);
    }
    .km-notice-box {
      padding: 0.75rem 0.875rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-status-warning-border);
      background: var(--km-status-warning-bg);
      color: var(--km-status-warning-text);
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
      header="Rescindir Contrato"
      [style]="{ width: '540px', maxWidth: '95vw' }"
    >
      @if (serverError(); as error) {
        <div class="km-inline-error" role="alert">
          <strong>{{ error.title }}</strong> — {{ error.detail }}
        </div>
      }

      <form class="km-dialog-form" [formGroup]="form" (ngSubmit)="onSubmit()" novalidate>
        <div class="km-field">
          <label class="km-field__label" for="term-date">Data de encerramento *</label>
          <p-datepicker
            inputId="term-date"
            formControlName="end_date"
            dateFormat="dd/mm/yy"
            [showIcon]="true"
            [fluid]="true"
            appendTo="body"
            (onSelect)="onDateChanged($event)"
          />
        </div>

        <div class="km-prorata-box">
          <strong>Prévia Pro-Rata (mês comercial de 30 dias · {{ preview().days }} dias)</strong>
          <div class="km-prorata-row">
            <span>Aluguel proporcional</span>
            <span class="km-numeric">{{ preview().proRataRentCents | centsToBrl }}</span>
          </div>
          <div class="km-prorata-row">
            <span>Condomínio proporcional</span>
            <span class="km-numeric">{{ preview().proRataCondoCents | centsToBrl }}</span>
          </div>
          <div class="km-prorata-row km-prorata-total">
            <span>Total estimado de acerto</span>
            <span class="km-numeric">{{ preview().totalCents | centsToBrl }}</span>
          </div>
        </div>

        <div class="km-notice-box">
          Ao confirmar a rescisão, todas as faturas futuras com status <strong>Pendente</strong> (e
          eventuais cobranças ativas no Asaas vinculadas a elas) serão canceladas automaticamente, e
          a unidade retornará ao status <strong>Disponível</strong>.
        </div>

        <div class="km-field">
          <label class="km-field__label" for="term-reason">Motivo da rescisão *</label>
          <textarea
            id="term-reason"
            pTextarea
            rows="3"
            class="km-full"
            placeholder="Descreva o motivo do encerramento (mín. 3 caracteres)..."
            formControlName="termination_reason"
          ></textarea>
          @if (form.controls.termination_reason.invalid && form.controls.termination_reason.touched) {
            <small class="km-field__error">Informe ao menos 3 caracteres.</small>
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
            severity="danger"
            label="Confirmar rescisão"
            icon="pi pi-times-circle"
            [loading]="saving()"
            [disabled]="saving()"
          />
        </div>
      </form>
    </p-dialog>
  `,
})
export class TerminateLeaseDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly leasesService = inject(LeasesService);
  private readonly messageService = inject(MessageService);

  readonly visible = input.required<boolean>();
  readonly lease = input<LeaseResponse | null>(null);
  readonly visibleChange = output<boolean>();
  readonly terminated = output<TerminateLeaseResponse>();

  protected readonly saving = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly selectedEndDate = signal<Date>(new Date());

  protected readonly form = this.fb.nonNullable.group({
    end_date: [new Date(), [Validators.required]],
    termination_reason: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(500)]],
  });

  protected readonly preview = computed(() => {
    const current = this.lease();
    if (!current) {
      return { days: 0, proRataRentCents: 0, proRataCondoCents: 0, totalCents: 0 };
    }
    return calculateProRataPreview(
      current.rent_amount_cents,
      current.condo_fee_cents,
      this.selectedEndDate()
    );
  });

  constructor() {
    effect(() => {
      if (!this.visible()) {
        return;
      }
      const today = new Date();
      this.selectedEndDate.set(today);
      this.serverError.set(null);
      this.form.reset({
        end_date: today,
        termination_reason: '',
      });
    });
  }

  protected onDateChanged(date: Date): void {
    this.selectedEndDate.set(date);
  }

  protected onSubmit(): void {
    const current = this.lease();
    if (!current || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.serverError.set(null);

    this.leasesService
      .terminateLease(current.id, {
        end_date: formatIsoDateOnly(raw.end_date),
        termination_reason: raw.termination_reason.trim(),
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (result) => {
          this.messageService.add({
            severity: 'success',
            summary: 'Contrato rescindido',
            detail: `Rescisão concluída. ${result.canceled_future_invoices} fatura(s) futura(s) cancelada(s).`,
          });
          this.terminated.emit(result);
          this.visibleChange.emit(false);
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }
}
