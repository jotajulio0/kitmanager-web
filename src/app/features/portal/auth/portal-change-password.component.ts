import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { PasswordModule } from 'primeng/password';
import { finalize } from 'rxjs';
import { ParsedProblemDetail, parseProblemDetail } from '../../../core/api/problem-detail.util';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import {
  PORTAL_PASSWORD_MAX_LENGTH,
  PORTAL_PASSWORD_MIN_LENGTH,
  evaluatePasswordStrength,
  strongPortalPasswordValidator,
} from '../../../core/utils/password-policy.util';
import { KmThemeToggleComponent } from '../../../shared/components/theme-toggle/km-theme-toggle.component';

function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const next = group.get('newPassword')?.value as string | undefined;
  const confirm = group.get('confirmPassword')?.value as string | undefined;
  if (!next || !confirm) {
    return null;
  }
  return next === confirm ? null : { passwordMismatch: true };
}

@Component({
  selector: 'km-portal-change-password',
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, PasswordModule, KmThemeToggleComponent],
  templateUrl: './portal-change-password.component.html',
  styleUrl: './portal-change-password.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalChangePasswordComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  protected readonly portalAuthStore = inject(PortalAuthStore);
  private readonly messageService = inject(MessageService);
  private readonly router = inject(Router);

  protected readonly submitting = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly newPasswordDraft = signal('');

  protected readonly form = this.fb.nonNullable.group(
    {
      currentPassword: ['', [Validators.required, Validators.maxLength(PORTAL_PASSWORD_MAX_LENGTH)]],
      newPassword: [
        '',
        [
          Validators.required,
          Validators.minLength(PORTAL_PASSWORD_MIN_LENGTH),
          Validators.maxLength(PORTAL_PASSWORD_MAX_LENGTH),
          strongPortalPasswordValidator(),
        ],
      ],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: [passwordsMatchValidator] }
  );

  protected readonly strength = computed(() => evaluatePasswordStrength(this.newPasswordDraft()));

  protected readonly isMandatoryGate = computed(() => this.portalAuthStore.mustChangePassword());

  ngOnInit(): void {
    this.form.controls.newPassword.valueChanges.subscribe((val) => {
      this.newPasswordDraft.set(val);
    });

    if (!this.portalAuthStore.tenantProfile()?.organizationName) {
      this.portalAuthStore.loadProfile().subscribe();
    }
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.serverError.set(null);

    const { currentPassword, newPassword } = this.form.getRawValue();

    this.portalAuthStore
      .changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          this.messageService.add({
            severity: 'success',
            summary: 'Senha atualizada com sucesso',
            detail: 'Sua nova senha pessoal foi salva. Bem-vindo ao Portal do Inquilino!',
          });
          void this.router.navigateByUrl('/portal/home');
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }

  protected logout(): void {
    this.portalAuthStore.logout().subscribe();
  }

  protected isInvalid(controlName: 'currentPassword' | 'newPassword' | 'confirmPassword'): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.touched || control.dirty);
  }

  protected hasMismatchError(): boolean {
    const confirm = this.form.controls.confirmPassword;
    return (
      Boolean(this.form.errors?.['passwordMismatch']) && (confirm.touched || confirm.dirty)
    );
  }
}
