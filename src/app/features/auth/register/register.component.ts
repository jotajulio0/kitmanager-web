import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { SelectButtonModule } from 'primeng/selectbutton';
import { finalize } from 'rxjs';
import { DocumentType } from '../../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../../core/api/problem-detail.util';
import { AuthStore } from '../../../core/auth/auth.store';
import {
  cnpjValidator,
  cpfValidator,
  digitsOnly,
  formatCpfCnpj,
} from '../../../core/utils/document.util';
import { KmThemeToggleComponent } from '../../../shared/components/theme-toggle/km-theme-toggle.component';

interface DocumentTypeOption {
  label: string;
  value: DocumentType;
}

function strongPasswordValidator(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value : '';
  if (!value) {
    return null;
  }
  const hasLetter = /[A-Za-z]/.test(value);
  const hasDigit = /\d/.test(value);
  return hasLetter && hasDigit ? null : { weakPassword: true };
}

@Component({
  selector: 'km-register',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    PasswordModule,
    SelectButtonModule,
    KmThemeToggleComponent,
  ],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly submitting = signal(false);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);
  protected readonly documentType = signal<DocumentType>('CPF');

  protected readonly documentTypeOptions: DocumentTypeOption[] = [
    { label: 'Pessoa Física (CPF)', value: 'CPF' },
    { label: 'Construtora / Imobiliária (CNPJ)', value: 'CNPJ' },
  ];

  protected readonly form = this.fb.nonNullable.group({
    documentType: ['CPF' as DocumentType, [Validators.required]],
    organizationName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    document: ['', [Validators.required, cpfValidator]],
    adminName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(8),
        Validators.maxLength(128),
        strongPasswordValidator,
      ],
    ],
  });

  protected readonly organizationLabel = computed(() =>
    this.documentType() === 'CPF'
      ? 'Nome da operação ou carteira'
      : 'Razão social ou nome da imobiliária'
  );

  protected readonly organizationPlaceholder = computed(() =>
    this.documentType() === 'CPF' ? 'Ex.: Residencial Flores' : 'Ex.: Horizonte Empreendimentos Ltda'
  );

  protected readonly documentLabel = computed(() =>
    this.documentType() === 'CPF' ? 'CPF' : 'CNPJ'
  );

  protected readonly documentPlaceholder = computed(() =>
    this.documentType() === 'CPF' ? '000.000.000-00' : '00.000.000/0000-00'
  );

  protected readonly documentMaxLength = computed(() => (this.documentType() === 'CPF' ? 14 : 18));

  constructor() {
    this.form.controls.documentType.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => {
        this.documentType.set(type);
        const docControl = this.form.controls.document;
        docControl.setValidators([
          Validators.required,
          type === 'CPF' ? cpfValidator : cnpjValidator,
        ]);
        docControl.updateValueAndValidity({ emitEvent: false });
      });
  }

  protected onDocumentBlur(): void {
    const raw = this.form.controls.document.value;
    const formatted = formatCpfCnpj(raw);
    if (formatted !== raw) {
      this.form.controls.document.setValue(formatted);
    }
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.serverError.set(null);

    const values = this.form.getRawValue();

    this.authStore
      .register({
        organization_name: values.organizationName.trim(),
        document: digitsOnly(values.document),
        document_type: values.documentType,
        admin_name: values.adminName.trim(),
        email: values.email.trim(),
        password: values.password,
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          void this.router.navigateByUrl('/dashboard');
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }

  protected isInvalid(
    controlName: 'organizationName' | 'document' | 'adminName' | 'email' | 'password'
  ): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && (control.touched || control.dirty);
  }
}
