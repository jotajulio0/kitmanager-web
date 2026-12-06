import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { SkeletonModule } from 'primeng/skeleton';
import { Subscription, finalize } from 'rxjs';
import { PortalAccessResponse, TenantResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import {
  PORTAL_PASSWORD_MAX_LENGTH,
  PORTAL_PASSWORD_MIN_LENGTH,
  generateSecureTemporaryPassword,
  strongPortalPasswordValidator,
} from '../../core/utils/password-policy.util';
import { buildWhatsAppChargeUrl } from '../../core/utils/whatsapp.util';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { TenantsService } from './tenants.service';

interface OneTimeCredentials {
  portalUrl: string;
  email: string;
  temporaryPassword: string;
  mode: 'created' | 'reset';
}

@Component({
  selector: 'km-tenant-portal-access-panel',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    PasswordModule,
    SkeletonModule,
    KmStatusPillComponent,
  ],
  templateUrl: './tenant-portal-access-panel.component.html',
  styleUrl: './tenant-portal-access-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantPortalAccessPanelComponent {
  private readonly fb = inject(FormBuilder);
  private readonly tenantsService = inject(TenantsService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  readonly tenant = input.required<TenantResponse>();

  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly portalAccess = signal<PortalAccessResponse | null>(null);

  // Create Dialog
  protected readonly createDialogVisible = signal(false);
  protected readonly creating = signal(false);
  protected readonly createError = signal<ParsedProblemDetail | null>(null);

  // Reset Password Dialog
  protected readonly resetDialogVisible = signal(false);
  protected readonly resetting = signal(false);
  protected readonly resetError = signal<ParsedProblemDetail | null>(null);

  // One-time credentials reveal dialog (password wiped from memory on close)
  protected readonly revealedCredentials = signal<OneTimeCredentials | null>(null);
  protected readonly copiedCredentials = signal(false);

  // Action loading states
  protected readonly unlocking = signal(false);
  protected readonly togglingActive = signal(false);

  protected readonly createForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    initialPassword: [
      '',
      [
        Validators.required,
        Validators.minLength(PORTAL_PASSWORD_MIN_LENGTH),
        Validators.maxLength(PORTAL_PASSWORD_MAX_LENGTH),
        strongPortalPasswordValidator(),
      ],
    ],
  });

  protected readonly resetForm = this.fb.nonNullable.group({
    newPassword: [
      '',
      [
        Validators.required,
        Validators.minLength(PORTAL_PASSWORD_MIN_LENGTH),
        Validators.maxLength(PORTAL_PASSWORD_MAX_LENGTH),
        strongPortalPasswordValidator(),
      ],
    ],
  });

  protected readonly isAnonymized = computed(() => Boolean(this.tenant().anonymized_at));

  protected readonly isLocked = computed(() => {
    const lockedUntil = this.portalAccess()?.locked_until;
    if (!lockedUntil) {
      return false;
    }
    return new Date(lockedUntil).getTime() > Date.now();
  });

  protected readonly credentialsWhatsAppUrl = computed(() => {
    const creds = this.revealedCredentials();
    const phone = this.tenant().phone;
    if (!creds || !phone || this.isAnonymized()) {
      return null;
    }

    const message = [
      `Olá, ${this.tenant().full_name}!`,
      creds.mode === 'created'
        ? 'Seu acesso ao Portal do Inquilino foi criado:'
        : 'Sua senha do Portal do Inquilino foi redefinida:',
      `Link do portal: ${creds.portalUrl}`,
      `E-mail: ${creds.email}`,
      `Senha temporária: ${creds.temporaryPassword}`,
      'No primeiro acesso, será solicitado que você cadastre uma nova senha pessoal.',
    ].join('\n');

    return buildWhatsAppChargeUrl(phone, message);
  });

  private readonly tenantReloadKey = computed(() => {
    const current = this.tenant();
    return `${current.id}:${current.anonymized_at ?? ''}`;
  });

  private loadSub: Subscription | null = null;

  constructor() {
    effect((onCleanup) => {
      // Track only primitive tenant ID + anonymization state so unrelated object
      // reference updates never trigger redundant fetches.
      this.tenantReloadKey();

      untracked(() => {
        const tenantId = this.tenant().id;
        this.clearRevealedCredentials();
        this.createDialogVisible.set(false);
        this.resetDialogVisible.set(false);
        this.loadPortalAccess(tenantId);
      });

      onCleanup(() => {
        this.loadSub?.unsubscribe();
        this.loadSub = null;
      });
    });
  }

  protected openCreateDialog(): void {
    if (this.isAnonymized()) {
      return;
    }

    this.createError.set(null);
    this.createForm.reset({
      email: this.tenant().email ?? '',
      initialPassword: '',
    });
    this.createDialogVisible.set(true);
  }

  protected closeCreateDialog(): void {
    this.createDialogVisible.set(false);
    this.createError.set(null);
    this.createForm.controls.initialPassword.setValue('');
  }

  protected onCreateDialogVisibleChange(visible: boolean): void {
    if (!visible) {
      this.closeCreateDialog();
    } else {
      this.createDialogVisible.set(true);
    }
  }

  protected generateInitialPassword(): void {
    const pwd = generateSecureTemporaryPassword(14);
    this.createForm.controls.initialPassword.setValue(pwd);
    this.createForm.controls.initialPassword.markAsDirty();
    this.createForm.controls.initialPassword.markAsTouched();
  }

  protected submitCreateAccess(): void {
    if (this.createForm.invalid || this.isAnonymized()) {
      this.createForm.markAllAsTouched();
      return;
    }

    const { email, initialPassword } = this.createForm.getRawValue();
    const normalizedEmail = email.trim();

    this.creating.set(true);
    this.createError.set(null);

    this.tenantsService
      .createPortalAccess(this.tenant().id, {
        email: normalizedEmail,
        initial_password: initialPassword,
      })
      .pipe(finalize(() => this.creating.set(false)))
      .subscribe({
        next: (created) => {
          this.portalAccess.set(created);
          this.createDialogVisible.set(false);
          this.createForm.reset({ email: '', initialPassword: '' });
          this.revealedCredentials.set({
            portalUrl: this.buildPortalLoginUrl(),
            email: created.email,
            temporaryPassword: initialPassword,
            mode: 'created',
          });
          this.copiedCredentials.set(false);
          this.messageService.add({
            severity: 'success',
            summary: 'Acesso ao portal criado',
            detail: `Credenciais geradas para ${created.email}.`,
          });
        },
        error: (err: unknown) => {
          this.createError.set(parseProblemDetail(err));
        },
      });
  }

  protected openResetDialog(): void {
    if (!this.portalAccess() || this.isAnonymized()) {
      return;
    }

    this.resetError.set(null);
    this.resetForm.reset({ newPassword: '' });
    this.resetDialogVisible.set(true);
  }

  protected closeResetDialog(): void {
    this.resetDialogVisible.set(false);
    this.resetError.set(null);
    this.resetForm.controls.newPassword.setValue('');
  }

  protected onResetDialogVisibleChange(visible: boolean): void {
    if (!visible) {
      this.closeResetDialog();
    } else {
      this.resetDialogVisible.set(true);
    }
  }

  protected generateResetPassword(): void {
    const pwd = generateSecureTemporaryPassword(14);
    this.resetForm.controls.newPassword.setValue(pwd);
    this.resetForm.controls.newPassword.markAsDirty();
    this.resetForm.controls.newPassword.markAsTouched();
  }

  protected submitResetPassword(): void {
    const access = this.portalAccess();
    if (!access || this.resetForm.invalid) {
      this.resetForm.markAllAsTouched();
      return;
    }

    const { newPassword } = this.resetForm.getRawValue();
    this.resetting.set(true);
    this.resetError.set(null);

    this.tenantsService
      .updatePortalAccess(this.tenant().id, { new_password: newPassword })
      .pipe(finalize(() => this.resetting.set(false)))
      .subscribe({
        next: (updated) => {
          this.portalAccess.set(updated);
          this.resetDialogVisible.set(false);
          this.resetForm.reset({ newPassword: '' });
          this.revealedCredentials.set({
            portalUrl: this.buildPortalLoginUrl(),
            email: updated.email,
            temporaryPassword: newPassword,
            mode: 'reset',
          });
          this.copiedCredentials.set(false);
          this.messageService.add({
            severity: 'success',
            summary: 'Senha redefinida',
            detail: 'Sessões anteriores foram revogadas. Compartilhe a nova senha temporária.',
          });
        },
        error: (err: unknown) => {
          this.resetError.set(parseProblemDetail(err));
        },
      });
  }

  protected unlockAccount(): void {
    if (!this.portalAccess() || this.unlocking()) {
      return;
    }

    this.unlocking.set(true);
    this.tenantsService
      .updatePortalAccess(this.tenant().id, { unlock: true })
      .pipe(finalize(() => this.unlocking.set(false)))
      .subscribe({
        next: (updated) => {
          this.portalAccess.set(updated);
          this.messageService.add({
            severity: 'success',
            summary: 'Conta desbloqueada',
            detail: 'O bloqueio por tentativas inválidas foi removido.',
          });
        },
        error: (err: unknown) => {
          const problem = parseProblemDetail(err);
          this.messageService.add({
            severity: 'error',
            summary: problem.title,
            detail: problem.detail,
          });
        },
      });
  }

  protected confirmToggleActive(): void {
    const access = this.portalAccess();
    if (!access) {
      return;
    }

    if (access.is_active) {
      this.confirmationService.confirm({
        header: 'Desativar acesso ao portal',
        message: `Deseja desativar o acesso de "${access.email}" ao Portal do Inquilino? Todas as sessões ativas serão encerradas imediatamente.`,
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: 'Desativar acesso',
        rejectLabel: 'Cancelar',
        acceptButtonStyleClass: 'p-button-danger',
        accept: () => {
          this.togglingActive.set(true);
          this.tenantsService
            .revokePortalAccess(this.tenant().id)
            .pipe(finalize(() => this.togglingActive.set(false)))
            .subscribe({
              next: () => {
                this.portalAccess.update((curr) => (curr ? { ...curr, is_active: false } : curr));
                this.messageService.add({
                  severity: 'success',
                  summary: 'Acesso desativado',
                  detail: 'O acesso ao portal foi suspenso e as sessões foram revogadas.',
                });
              },
              error: (err: unknown) => {
                const problem = parseProblemDetail(err);
                this.messageService.add({
                  severity: 'error',
                  summary: problem.title,
                  detail: problem.detail,
                });
              },
            });
        },
      });
      return;
    }

    this.confirmationService.confirm({
      header: 'Reativar acesso ao portal',
      message: `Deseja reativar o acesso de "${access.email}" ao Portal do Inquilino?`,
      icon: 'pi pi-check-circle',
      acceptLabel: 'Reativar acesso',
      rejectLabel: 'Cancelar',
      accept: () => {
        this.togglingActive.set(true);
        this.tenantsService
          .updatePortalAccess(this.tenant().id, { is_active: true })
          .pipe(finalize(() => this.togglingActive.set(false)))
          .subscribe({
            next: (updated) => {
              this.portalAccess.set(updated);
              this.messageService.add({
                severity: 'success',
                summary: 'Acesso reativado',
                detail: 'O inquilino já pode acessar o portal novamente.',
              });
            },
            error: (err: unknown) => {
              const problem = parseProblemDetail(err);
              this.messageService.add({
                severity: 'error',
                summary: problem.title,
                detail: problem.detail,
              });
            },
          });
      },
    });
  }

  protected copyCredentials(): void {
    const creds = this.revealedCredentials();
    if (!creds) {
      return;
    }

    const text = [
      `Link do portal: ${creds.portalUrl}`,
      `E-mail: ${creds.email}`,
      `Senha inicial: ${creds.temporaryPassword}`,
      'No primeiro acesso, será solicitado que você cadastre uma nova senha pessoal.',
    ].join('\n');

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(() => {
        this.copiedCredentials.set(true);
        this.messageService.add({
          severity: 'success',
          summary: 'Dados copiados',
          detail: 'Link, e-mail e senha temporária copiados para a área de transferência.',
        });
      });
    } else {
      this.copiedCredentials.set(true);
    }
  }

  protected clearRevealedCredentials(): void {
    this.revealedCredentials.set(null);
    this.copiedCredentials.set(false);
  }

  protected isCreateFieldInvalid(controlName: 'email' | 'initialPassword'): boolean {
    const control = this.createForm.controls[controlName];
    return control.invalid && (control.touched || control.dirty);
  }

  protected isResetFieldInvalid(): boolean {
    const control = this.resetForm.controls.newPassword;
    return control.invalid && (control.touched || control.dirty);
  }

  protected reload(): void {
    this.loadPortalAccess(this.tenant().id);
  }

  private loadPortalAccess(tenantId: string): void {
    this.loadSub?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(null);

    this.loadSub = this.tenantsService
      .getPortalAccess(tenantId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (access) => {
          this.portalAccess.set(access);
        },
        error: (err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 404) {
            this.portalAccess.set(null);
            return;
          }
          this.portalAccess.set(null);
          this.loadError.set(parseProblemDetail(err).detail);
        },
      });
  }

  private buildPortalLoginUrl(): string {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/portal/login`;
    }
    return '/portal/login';
  }
}
