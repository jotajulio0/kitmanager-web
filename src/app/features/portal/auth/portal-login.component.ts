import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { finalize } from 'rxjs';
import { ParsedProblemDetail, parseProblemDetail } from '../../../core/api/problem-detail.util';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { KmThemeToggleComponent } from '../../../shared/components/theme-toggle/km-theme-toggle.component';

@Component({
  selector: 'km-portal-login',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    KmThemeToggleComponent,
  ],
  templateUrl: './portal-login.component.html',
  styleUrl: './portal-login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalLoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly portalAuthStore = inject(PortalAuthStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly submitting = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
  });

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.serverError.set(null);

    const { email, password } = this.form.getRawValue();

    this.portalAuthStore
      .login({ email: email.trim(), password })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (response) => {
          if (response.must_change_password) {
            void this.router.navigateByUrl('/portal/change-password');
            return;
          }

          const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
          const safeTarget =
            returnUrl && returnUrl.startsWith('/portal/') && !returnUrl.startsWith('//')
              ? returnUrl
              : '/portal/home';
          void this.router.navigateByUrl(safeTarget);
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }

  protected isInvalid(controlName: 'email' | 'password'): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.touched || control.dirty);
  }
}
