import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { SkeletonModule } from 'primeng/skeleton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import {
  NotificationConfigResponse,
  SendTestNotificationResponse,
  UpsertNotificationConfigRequest,
} from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import {
  digitsOnly,
  formatPhoneBr,
  isValidBrazilianPhone,
} from '../../core/utils/document.util';
import { KmPaywallGateComponent } from '../../shared/components/paywall-gate/km-paywall-gate.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import {
  NotificationsService,
  mapTestNotificationError,
  notificationDeliveryStatusMeta,
} from '../notifications/notifications.service';

const notificationConfigCrossValidator: ValidatorFn = (
  group: AbstractControl
): ValidationErrors | null => {
  const whatsappEnabled = Boolean(group.get('whatsapp_enabled')?.value);
  const adminEnabled = Boolean(group.get('admin_whatsapp_enabled')?.value);
  const rawPhone = String(group.get('admin_whatsapp_phone')?.value ?? '').trim();
  const dueReminderEnabled = Boolean(group.get('notify_invoice_due_reminder')?.value);
  const firstDays = group.get('due_reminder_first_days')?.value as number | null;
  const secondEnabled = Boolean(group.get('enable_second_due_reminder')?.value);
  const secondDays = group.get('due_reminder_second_days')?.value as number | null;

  const errors: ValidationErrors = {};

  if (whatsappEnabled && adminEnabled) {
    if (!digitsOnly(rawPhone)) {
      errors['adminPhoneRequired'] = true;
    } else if (!isValidBrazilianPhone(rawPhone)) {
      errors['adminPhoneInvalid'] = true;
    }
  } else if (digitsOnly(rawPhone) && !isValidBrazilianPhone(rawPhone)) {
    errors['adminPhoneInvalid'] = true;
  }

  if (dueReminderEnabled && secondEnabled) {
    if (
      typeof secondDays !== 'number' ||
      !Number.isInteger(secondDays) ||
      secondDays < 0 ||
      secondDays > 27
    ) {
      errors['secondReminderRange'] = true;
    } else if (typeof firstDays === 'number' && secondDays >= firstDays) {
      errors['secondReminderNotLessThanFirst'] = true;
    }
  }

  return Object.keys(errors).length > 0 ? errors : null;
};

@Component({
  selector: 'km-notification-settings',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    ProgressBarModule,
    SkeletonModule,
    ToggleSwitchModule,
    KmPaywallGateComponent,
    KmStatusPillComponent,
  ],
  templateUrl: './notification-settings.component.html',
  styleUrl: './notification-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly notificationsService = inject(NotificationsService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<ParsedProblemDetail | null>(null);
  protected readonly config = signal<NotificationConfigResponse | null>(null);
  protected readonly saving = signal(false);
  protected readonly testing = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly testError = signal<ParsedProblemDetail | null>(null);
  protected readonly testResult = signal<SendTestNotificationResponse | null>(null);
  protected readonly testDialogVisible = signal(false);

  protected readonly notificationDeliveryStatusMeta = notificationDeliveryStatusMeta;

  protected readonly form = this.fb.group(
    {
      whatsapp_enabled: this.fb.nonNullable.control(true),
      admin_whatsapp_enabled: this.fb.nonNullable.control(true),
      admin_whatsapp_phone: this.fb.nonNullable.control('', [Validators.maxLength(30)]),
      notify_invoice_issued: this.fb.nonNullable.control(true),
      notify_invoice_due_reminder: this.fb.nonNullable.control(true),
      due_reminder_first_days: this.fb.nonNullable.control(7, [
        Validators.required,
        Validators.min(1),
        Validators.max(28),
      ]),
      enable_second_due_reminder: this.fb.nonNullable.control(true),
      due_reminder_second_days: this.fb.control<number | null>(1, [
        Validators.min(0),
        Validators.max(27),
      ]),
      notify_payment_confirmed_tenant: this.fb.nonNullable.control(true),
      notify_payment_confirmed_owner: this.fb.nonNullable.control(true),
      notify_invoice_overdue_tenant: this.fb.nonNullable.control(true),
      notify_invoice_overdue_owner: this.fb.nonNullable.control(true),
      notify_lease_readjustment_owner: this.fb.nonNullable.control(true),
      lease_readjustment_days_before: this.fb.nonNullable.control(30, [
        Validators.required,
        Validators.min(1),
        Validators.max(90),
      ]),
      notify_lease_expiring_owner: this.fb.nonNullable.control(true),
      lease_expiring_days_before: this.fb.nonNullable.control(30, [
        Validators.required,
        Validators.min(1),
        Validators.max(90),
      ]),
    },
    { validators: [notificationConfigCrossValidator] }
  );

  protected readonly quotaPercent = computed(() => {
    const cfg = this.config();
    if (!cfg || cfg.monthly_whatsapp_quota <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((cfg.monthly_whatsapp_sent / cfg.monthly_whatsapp_quota) * 100));
  });

  protected readonly quotaRemaining = computed(() => {
    const cfg = this.config();
    if (!cfg) {
      return 0;
    }
    return Math.max(0, cfg.monthly_whatsapp_quota - cfg.monthly_whatsapp_sent);
  });

  protected readonly quotaTone = computed<'success' | 'warning' | 'danger'>(() => {
    const pct = this.quotaPercent();
    if (pct >= 100) {
      return 'danger';
    }
    if (pct >= 80) {
      return 'warning';
    }
    return 'success';
  });

  protected readonly canSendTest = computed(() => {
    const cfg = this.config();
    if (!cfg || this.saving() || this.testing()) {
      return false;
    }
    const hasSavedPhone = Boolean(
      (cfg.admin_whatsapp_phone && digitsOnly(cfg.admin_whatsapp_phone)) ||
        cfg.admin_whatsapp_phone_masked
    );
    return cfg.whatsapp_enabled && cfg.admin_whatsapp_enabled && hasSavedPhone;
  });

  ngOnInit(): void {
    this.loadConfig();
  }

  protected loadConfig(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.notificationsService
      .getSettings()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (cfg) => {
          this.config.set(cfg);
          this.patchFormFromConfig(cfg);
        },
        error: (err: unknown) => {
          this.loadError.set(parseProblemDetail(err));
        },
      });
  }

  protected formatAdminPhone(): void {
    const current = this.form.controls.admin_whatsapp_phone.value;
    const formatted = formatPhoneBr(current);
    if (formatted !== current) {
      this.form.controls.admin_whatsapp_phone.setValue(formatted);
    }
    this.form.controls.admin_whatsapp_phone.markAsTouched();
    this.form.updateValueAndValidity();
  }

  protected onSecondReminderToggle(enabled: boolean): void {
    if (enabled) {
      const first = this.form.controls.due_reminder_first_days.value ?? 7;
      const currentSecond = this.form.controls.due_reminder_second_days.value;
      if (currentSecond === null || currentSecond >= first) {
        this.form.controls.due_reminder_second_days.setValue(Math.max(0, first - 1));
      }
    }
    this.form.updateValueAndValidity();
  }

  protected getAdminPhoneError(): string | null {
    const ctrl = this.form.controls.admin_whatsapp_phone;
    const show = ctrl.touched || ctrl.dirty || this.form.touched;
    if (show && this.form.hasError('adminPhoneRequired')) {
      return 'Informe o número de WhatsApp do administrador para ativar alertas administrativos.';
    }
    if (show && this.form.hasError('adminPhoneInvalid')) {
      return 'Informe um número de WhatsApp brasileiro válido com DDD (ex.: (11) 98765-4321).';
    }
    return this.getServerFieldError('admin_whatsapp_phone');
  }

  protected getSecondReminderError(): string | null {
    const ctrl = this.form.controls.due_reminder_second_days;
    const show =
      ctrl.touched ||
      ctrl.dirty ||
      this.form.controls.due_reminder_first_days.dirty ||
      this.form.touched;
    if (show && this.form.hasError('secondReminderNotLessThanFirst')) {
      return 'O segundo lembrete deve ocorrer menos dias antes do vencimento do que o primeiro.';
    }
    if (show && this.form.hasError('secondReminderRange')) {
      return 'Informe um número inteiro entre 0 e 27 dias.';
    }
    return this.getServerFieldError('due_reminder_second_days');
  }

  protected getServerFieldError(fieldName: string): string | null {
    const err = this.serverError();
    if (!err) {
      return null;
    }
    const found = err.fieldErrors.find((fe) => fe.field === fieldName);
    return found?.message ?? null;
  }

  protected onSubmit(): void {
    this.form.markAllAsTouched();
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      return;
    }

    const raw = this.form.getRawValue();
    const trimmedPhone = raw.admin_whatsapp_phone.trim();

    // Strict UpsertNotificationConfigRequest — NEVER include read-only response fields
    const payload: UpsertNotificationConfigRequest = {
      whatsapp_enabled: raw.whatsapp_enabled,
      admin_whatsapp_enabled: raw.admin_whatsapp_enabled,
      admin_whatsapp_phone: trimmedPhone ? trimmedPhone : null,
      notify_invoice_issued: raw.notify_invoice_issued,
      notify_invoice_due_reminder: raw.notify_invoice_due_reminder,
      due_reminder_first_days: Math.trunc(Number(raw.due_reminder_first_days)),
      due_reminder_second_days: raw.enable_second_due_reminder
        ? Math.trunc(Number(raw.due_reminder_second_days ?? 0))
        : null,
      notify_payment_confirmed_tenant: raw.notify_payment_confirmed_tenant,
      notify_payment_confirmed_owner: raw.notify_payment_confirmed_owner,
      notify_invoice_overdue_tenant: raw.notify_invoice_overdue_tenant,
      notify_invoice_overdue_owner: raw.notify_invoice_overdue_owner,
      notify_lease_readjustment_owner: raw.notify_lease_readjustment_owner,
      lease_readjustment_days_before: Math.trunc(Number(raw.lease_readjustment_days_before)),
      notify_lease_expiring_owner: raw.notify_lease_expiring_owner,
      lease_expiring_days_before: Math.trunc(Number(raw.lease_expiring_days_before)),
    };

    this.saving.set(true);
    this.serverError.set(null);
    this.testError.set(null);

    this.notificationsService
      .updateSettings(payload)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (saved) => {
          this.config.set(saved);
          this.patchFormFromConfig(saved);
          this.messageService.add({
            severity: 'success',
            summary: 'Notificações salvas',
            detail: saved.whatsapp_enabled
              ? 'As preferências de WhatsApp da organização foram atualizadas.'
              : 'As notificações automáticas por WhatsApp foram pausadas.',
          });
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }

  protected sendTestNotification(): void {
    if (this.testing() || this.saving()) {
      return;
    }

    if (this.form.dirty) {
      this.testError.set({
        status: 422,
        title: 'Alterações não salvas',
        detail: 'Salve suas alterações antes de enviar uma mensagem de teste.',
        fieldErrors: [],
      });
      return;
    }

    this.testing.set(true);
    this.testError.set(null);

    this.notificationsService
      .sendTest()
      .pipe(finalize(() => this.testing.set(false)))
      .subscribe({
        next: (res) => {
          this.testResult.set(res);
          this.testDialogVisible.set(true);
          this.config.update((curr) =>
            curr
              ? { ...curr, monthly_whatsapp_sent: curr.monthly_whatsapp_sent + 1 }
              : curr
          );
          this.messageService.add({
            severity: 'success',
            summary: 'WhatsApp de teste enviado',
            detail: `Mensagem enviada para ${res.recipient_masked}.`,
          });
        },
        error: (err: unknown) => {
          const mapped = mapTestNotificationError(err);
          this.testError.set(mapped);
          this.messageService.add({
            severity: mapped.status === 429 ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
            life: 6000,
          });
        },
      });
  }

  private patchFormFromConfig(cfg: NotificationConfigResponse): void {
    const hasSecond =
      cfg.due_reminder_second_days !== null && cfg.due_reminder_second_days !== undefined;
    this.form.reset({
      whatsapp_enabled: cfg.whatsapp_enabled,
      admin_whatsapp_enabled: cfg.admin_whatsapp_enabled,
      admin_whatsapp_phone: cfg.admin_whatsapp_phone ? formatPhoneBr(cfg.admin_whatsapp_phone) : '',
      notify_invoice_issued: cfg.notify_invoice_issued,
      notify_invoice_due_reminder: cfg.notify_invoice_due_reminder,
      due_reminder_first_days: cfg.due_reminder_first_days,
      enable_second_due_reminder: hasSecond,
      due_reminder_second_days: hasSecond ? (cfg.due_reminder_second_days ?? 1) : 1,
      notify_payment_confirmed_tenant: cfg.notify_payment_confirmed_tenant,
      notify_payment_confirmed_owner: cfg.notify_payment_confirmed_owner,
      notify_invoice_overdue_tenant: cfg.notify_invoice_overdue_tenant,
      notify_invoice_overdue_owner: cfg.notify_invoice_overdue_owner,
      notify_lease_readjustment_owner: cfg.notify_lease_readjustment_owner,
      lease_readjustment_days_before: cfg.lease_readjustment_days_before,
      notify_lease_expiring_owner: cfg.notify_lease_expiring_owner,
      lease_expiring_days_before: cfg.lease_expiring_days_before,
    });
    this.form.markAsPristine();
  }
}
