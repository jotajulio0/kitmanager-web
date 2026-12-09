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
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { Observable, Subscription, finalize } from 'rxjs';
import { RequestOTPResponse, SignDocumentRequest } from '../../../core/signatures/signature.models';
import {
  MappedSignatureError,
  mapSignatureError,
} from '../../../core/signatures/signature-error.util';
import {
  formatSignatureCpf,
  isValidSignatureCpf,
  sanitizeOtpCode,
  stripNonAsciiDigits,
} from '../../../core/signatures/signature.utils';

@Component({
  selector: 'km-signature-signing-form',
  imports: [FormsModule, ButtonModule, CheckboxModule, InputTextModule],
  templateUrl: './signature-signing-form.component.html',
  styleUrl: './signature-signing-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignatureSigningFormComponent {
  private readonly destroyRef = inject(DestroyRef);

  readonly consentText = input.required<string>();
  readonly maskedPhone = input.required<string>();
  readonly maskedCpf = input<string | null | undefined>(null);
  readonly busy = input<boolean>(false);
  readonly error = input<unknown>(null);
  readonly errorMessage = input<string | null | undefined>(null);
  readonly otpResponse = input<RequestOTPResponse | null | undefined>(null);

  /**
   * Optional Observable factory used when the form manages the OTP request
   * directly (Staff, Portal, or Public Link). When omitted, clicking the button
   * emits `(requestOtp)` instead.
   */
  readonly requestOtpFn = input<(() => Observable<RequestOTPResponse>) | null | undefined>(null);

  /**
   * Optional Observable factory used when the form manages the signing request
   * directly. When omitted, submitting emits `(submitSign)` instead.
   */
  readonly signFn = input<
    ((payload: SignDocumentRequest) => Observable<unknown>) | null | undefined
  >(null);

  readonly requestOtp = output<void>();
  readonly otpSent = output<RequestOTPResponse>();
  readonly submitSign = output<SignDocumentRequest>();
  readonly signed = output<unknown>();

  protected readonly otpCode = signal<string>('');
  protected readonly cpfInput = signal<string>('');
  protected readonly cpfTouched = signal<boolean>(false);
  protected readonly acceptedTerms = signal<boolean>(false);

  protected readonly sendingOtp = signal<boolean>(false);
  protected readonly internalSubmitting = signal<boolean>(false);
  protected readonly internalError = signal<MappedSignatureError | null>(null);
  protected readonly lastOtpResponse = signal<RequestOTPResponse | null>(null);
  protected readonly cooldownSeconds = signal<number>(0);

  private cooldownIntervalId: ReturnType<typeof setInterval> | null = null;
  private otpRequestSub: Subscription | null = null;
  private signRequestSub: Subscription | null = null;
  private lastAppliedOtpRef: RequestOTPResponse | null = null;
  private lastAppliedErrorRef: unknown = null;
  private submitTickGuard = false;

  protected readonly effectiveDestination = computed(
    () => this.lastOtpResponse()?.destination_masked || this.maskedPhone(),
  );

  protected readonly otpExpiryMinutes = computed(() => {
    const response = this.lastOtpResponse();
    if (!response?.expires_at) {
      return 10;
    }
    const expiresMs = Date.parse(response.expires_at);
    if (Number.isNaN(expiresMs)) {
      return 10;
    }
    const minutes = Math.round((expiresMs - Date.now()) / 60_000);
    return minutes > 0 ? minutes : 10;
  });

  protected readonly isOtpValid = computed(() => this.otpCode().length === 6);

  protected readonly isCpfValid = computed(() => isValidSignatureCpf(this.cpfInput()));

  protected readonly showCpfInvalidError = computed(() => {
    const digits = stripNonAsciiDigits(this.cpfInput());
    if (digits.length === 0) {
      return false;
    }
    return (this.cpfTouched() || digits.length === 11) && !this.isCpfValid();
  });

  protected readonly isSubmitting = computed(() => this.busy() || this.internalSubmitting());

  protected readonly isRequestOtpDisabled = computed(
    () => this.sendingOtp() || this.isSubmitting() || this.cooldownSeconds() > 0,
  );

  protected readonly otpButtonLabel = computed(() => {
    if (this.sendingOtp()) {
      return 'Enviando código...';
    }
    const remaining = this.cooldownSeconds();
    if (remaining > 0) {
      return `Reenviar em ${remaining}s`;
    }
    return this.lastOtpResponse() ? 'Reenviar código via WhatsApp' : 'Enviar código via WhatsApp';
  });

  protected readonly canSubmit = computed(
    () =>
      this.isOtpValid() &&
      this.isCpfValid() &&
      this.acceptedTerms() &&
      !this.isSubmitting() &&
      !this.sendingOtp(),
  );

  protected readonly resolvedError = computed<{ title: string; detail: string } | null>(() => {
    const localError = this.internalError();
    if (localError) {
      return { title: localError.title, detail: localError.detail };
    }

    const externalMessage = this.errorMessage()?.trim();
    if (externalMessage) {
      return { title: 'Não foi possível concluir', detail: externalMessage };
    }

    const externalError = this.error();
    if (externalError) {
      const mapped = mapSignatureError(externalError);
      return { title: mapped.title, detail: mapped.detail };
    }

    return null;
  });

  constructor() {
    effect(() => {
      const externalOtp = this.otpResponse();
      if (externalOtp && externalOtp !== this.lastAppliedOtpRef) {
        this.lastAppliedOtpRef = externalOtp;
        untracked(() => {
          this.applyOtpResponse(externalOtp);
        });
      }
    });

    effect(() => {
      const externalError = this.error();
      if (externalError && externalError !== this.lastAppliedErrorRef) {
        this.lastAppliedErrorRef = externalError;
        const mapped = mapSignatureError(externalError);
        if (mapped.retryAfterSeconds && mapped.retryAfterSeconds > 0) {
          untracked(() => {
            this.startCooldown(mapped.retryAfterSeconds!);
          });
        }
      }
    });

    this.destroyRef.onDestroy(() => {
      this.clearCooldownTimer();
      this.otpRequestSub?.unsubscribe();
      this.signRequestSub?.unsubscribe();
    });
  }

  protected onRequestOtpClick(): void {
    if (this.isRequestOtpDisabled()) {
      return;
    }

    this.internalError.set(null);

    const requestFn = this.requestOtpFn();
    if (!requestFn) {
      this.requestOtp.emit();
      return;
    }

    this.sendingOtp.set(true);
    this.otpRequestSub?.unsubscribe();
    this.otpRequestSub = requestFn()
      .pipe(finalize(() => this.sendingOtp.set(false)))
      .subscribe({
        next: (response) => {
          this.applyOtpResponse(response);
          this.otpSent.emit(response);
        },
        error: (err: unknown) => {
          const mapped = mapSignatureError(err);
          this.internalError.set(mapped);
          if (mapped.retryAfterSeconds && mapped.retryAfterSeconds > 0) {
            this.startCooldown(mapped.retryAfterSeconds);
          }
        },
      });
  }

  protected onOtpInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const cleaned = sanitizeOtpCode(inputEl?.value ?? '');
    this.otpCode.set(cleaned);
    if (inputEl && inputEl.value !== cleaned) {
      inputEl.value = cleaned;
    }
    if (this.internalError()) {
      this.internalError.set(null);
    }
  }

  protected onCpfInput(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const formatted = formatSignatureCpf(inputEl?.value ?? '');
    this.cpfInput.set(formatted);
    if (inputEl && inputEl.value !== formatted) {
      inputEl.value = formatted;
    }
    if (this.internalError()) {
      this.internalError.set(null);
    }
  }

  protected onCpfBlur(): void {
    this.cpfTouched.set(true);
  }

  protected onAcceptedTermsChange(checked: boolean): void {
    this.acceptedTerms.set(Boolean(checked));
    if (this.internalError()) {
      this.internalError.set(null);
    }
  }

  protected onSubmit(event?: Event): void {
    event?.preventDefault();
    if (!this.canSubmit() || this.submitTickGuard) {
      return;
    }

    const payload: SignDocumentRequest = {
      otp_code: this.otpCode(),
      cpf: stripNonAsciiDigits(this.cpfInput()),
      accepted_terms: true,
    };

    this.internalError.set(null);

    const signFn = this.signFn();
    if (!signFn) {
      this.submitTickGuard = true;
      queueMicrotask(() => {
        this.submitTickGuard = false;
      });
      this.submitSign.emit(payload);
      return;
    }

    this.internalSubmitting.set(true);
    this.signRequestSub?.unsubscribe();
    this.signRequestSub = signFn(payload)
      .pipe(finalize(() => this.internalSubmitting.set(false)))
      .subscribe({
        next: (response) => {
          this.signed.emit(response);
        },
        error: (err: unknown) => {
          const mapped = mapSignatureError(err);
          this.internalError.set(mapped);
          if (mapped.retryAfterSeconds && mapped.retryAfterSeconds > 0) {
            this.startCooldown(mapped.retryAfterSeconds);
          }
        },
      });
  }

  private applyOtpResponse(response: RequestOTPResponse): void {
    this.lastOtpResponse.set(response);
    const resendMs = Date.parse(response.resend_available_at);
    const seconds = Number.isNaN(resendMs)
      ? 60
      : Math.max(0, Math.ceil((resendMs - Date.now()) / 1000));
    this.startCooldown(seconds);
  }

  private startCooldown(seconds: number): void {
    this.clearCooldownTimer();
    const initial = Math.max(0, Math.ceil(seconds));
    if (initial <= 0) {
      this.cooldownSeconds.set(0);
      return;
    }

    const targetMs = Date.now() + initial * 1000;
    this.cooldownSeconds.set(initial);

    this.cooldownIntervalId = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      this.cooldownSeconds.set(remaining);
      if (remaining <= 0) {
        this.clearCooldownTimer();
      }
    }, 1000);
  }

  private clearCooldownTimer(): void {
    if (this.cooldownIntervalId !== null) {
      clearInterval(this.cooldownIntervalId);
      this.cooldownIntervalId = null;
    }
  }
}
