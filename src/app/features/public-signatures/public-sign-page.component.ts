import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import {
  Observable,
  Subscription,
  catchError,
  distinctUntilChanged,
  filter,
  finalize,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { PublicSignatureApiService } from '../../core/signatures/public-signature-api.service';
import {
  MappedSignatureError,
  mapSignatureError,
  mapSignatureErrorAsync,
} from '../../core/signatures/signature-error.util';
import {
  PublicEnvelopeResponse,
  RequestOTPResponse,
  SignDocumentRequest,
} from '../../core/signatures/signature.models';
import {
  ManagedBlobUrl,
  downloadSignaturePdfBlob,
  signatureDocumentTypeLabel,
  signatureEnvelopeStatusBadge,
  signatureSignerRoleLabel,
  signatureSignerStatusBadge,
} from '../../core/signatures/signature.utils';
import { sanitizeFilenameSegment } from '../../core/utils/download.util';
import { SignatureSigningFormComponent } from '../../shared/components/signature-signing-form/signature-signing-form.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { PublicSignatureLayoutComponent } from './public-signature-layout.component';

interface PublicLoadError {
  status: number;
  title: string;
  detail: string;
  canRetry: boolean;
}

@Component({
  selector: 'km-public-sign-page',
  imports: [
    DatePipe,
    RouterLink,
    ButtonModule,
    SkeletonModule,
    KmStatusPillComponent,
    SignatureSigningFormComponent,
    PublicSignatureLayoutComponent,
  ],
  templateUrl: './public-sign-page.component.html',
  styleUrl: './public-sign-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicSignPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly publicSignatureApi = inject(PublicSignatureApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  private readonly previewBlobManager = new ManagedBlobUrl(this.destroyRef);
  private currentToken = '';
  private refreshSub: Subscription | null = null;
  private previewSub: Subscription | null = null;
  private downloadSub: Subscription | null = null;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly loading = signal(true);
  protected readonly loadError = signal<PublicLoadError | null>(null);
  protected readonly envelope = signal<PublicEnvelopeResponse | null>(null);

  protected readonly previewOpen = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly previewError = signal<MappedSignatureError | null>(null);
  protected readonly previewSafeUrl = signal<SafeResourceUrl | null>(null);
  protected readonly downloading = signal(false);
  protected readonly downloadError = signal<MappedSignatureError | null>(null);
  protected readonly copiedKey = signal<string | null>(null);

  protected readonly signatureDocumentTypeLabel = signatureDocumentTypeLabel;
  protected readonly signatureEnvelopeStatusBadge = signatureEnvelopeStatusBadge;
  protected readonly signatureSignerRoleLabel = signatureSignerRoleLabel;
  protected readonly signatureSignerStatusBadge = signatureSignerStatusBadge;

  protected readonly canSignNow = computed(() => {
    const env = this.envelope();
    return Boolean(
      env && env.status === 'PENDING' && env.signer_status === 'PENDING' && env.otp_ready,
    );
  });

  protected readonly otpNotReadyPending = computed(() => {
    const env = this.envelope();
    return Boolean(
      env && env.status === 'PENDING' && env.signer_status === 'PENDING' && !env.otp_ready,
    );
  });

  protected readonly signedWaitingCompletion = computed(() => {
    const env = this.envelope();
    return Boolean(env && env.signer_status === 'SIGNED' && env.status !== 'COMPLETED');
  });

  protected readonly completedAndReady = computed(() => {
    const env = this.envelope();
    return Boolean(env && env.status === 'COMPLETED' && env.signed_pdf_ready);
  });

  protected readonly requestOtpFn = computed<(() => Observable<RequestOTPResponse>) | null>(() => {
    const env = this.envelope();
    if (!env || !this.currentToken) {
      return null;
    }
    const token = this.currentToken;
    return () => this.publicSignatureApi.requestPublicOtp(token);
  });

  protected readonly signDocumentFn = computed<
    ((req: SignDocumentRequest) => Observable<PublicEnvelopeResponse>) | null
  >(() => {
    const env = this.envelope();
    if (!env || !this.currentToken) {
      return null;
    }
    const token = this.currentToken;
    return (req: SignDocumentRequest) => this.publicSignatureApi.signPublicDocument(token, req);
  });

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('token')?.trim() ?? ''),
        filter((token) => token.length > 0),
        distinctUntilChanged(),
        tap((token) => {
          this.currentToken = token;
          this.loading.set(true);
          this.loadError.set(null);
          this.envelope.set(null);
          this.downloadError.set(null);
          this.closePreview();
        }),
        switchMap((token) =>
          this.publicSignatureApi.getPublicEnvelope(token).pipe(
            catchError((err: unknown) => {
              this.loadError.set(this.mapPublicLoadError(err));
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((env) => {
        if (env) {
          this.envelope.set(env);
        }
        this.loading.set(false);
      });

    this.destroyRef.onDestroy(() => {
      this.refreshSub?.unsubscribe();
      this.previewSub?.unsubscribe();
      this.downloadSub?.unsubscribe();
      this.previewBlobManager.revoke();
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }
    });
  }

  protected retryLoad(): void {
    if (!this.currentToken || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.loadError.set(null);
    this.refreshSub?.unsubscribe();
    this.refreshSub = this.publicSignatureApi
      .getPublicEnvelope(this.currentToken)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (env) => this.envelope.set(env),
        error: (err: unknown) => this.loadError.set(this.mapPublicLoadError(err)),
      });
  }

  protected loadPdfPreview(): void {
    if (!this.currentToken || this.previewLoading()) {
      return;
    }
    this.previewOpen.set(true);
    this.previewLoading.set(true);
    this.previewError.set(null);
    this.previewSafeUrl.set(null);
    this.previewBlobManager.revoke();

    this.previewSub?.unsubscribe();
    this.previewSub = this.publicSignatureApi
      .downloadPublicDocument(this.currentToken)
      .pipe(finalize(() => this.previewLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const objectUrl = this.previewBlobManager.replace(blob);
          if (objectUrl.startsWith('blob:')) {
            this.previewSafeUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl));
          }
        },
        error: async (err: unknown) => {
          this.previewError.set(await mapSignatureErrorAsync(err));
        },
      });
  }

  protected closePreview(): void {
    this.previewSub?.unsubscribe();
    this.previewOpen.set(false);
    this.previewLoading.set(false);
    this.previewError.set(null);
    this.previewSafeUrl.set(null);
    this.previewBlobManager.revoke();
  }

  protected downloadPdf(): void {
    const env = this.envelope();
    if (!env || !this.currentToken || this.downloading()) {
      return;
    }
    this.downloading.set(true);
    this.downloadError.set(null);
    this.downloadSub?.unsubscribe();
    this.downloadSub = this.publicSignatureApi
      .downloadPublicDocument(this.currentToken)
      .pipe(finalize(() => this.downloading.set(false)))
      .subscribe({
        next: (blob) => {
          const slug = sanitizeFilenameSegment(env.title) || env.envelope_id.slice(0, 8);
          const suffix = env.signed_pdf_ready ? 'assinado' : 'documento';
          downloadSignaturePdfBlob(blob, `${slug}-${suffix}.pdf`);
        },
        error: async (err: unknown) => {
          this.downloadError.set(await mapSignatureErrorAsync(err));
        },
      });
  }

  protected onSigned(response: unknown): void {
    const updated = response as PublicEnvelopeResponse | null;
    if (updated && typeof updated === 'object' && 'envelope_id' in updated) {
      this.envelope.set(updated);
    }
  }

  protected async copyText(key: string, value: string | null | undefined): Promise<void> {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      this.copiedKey.set(key);
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }
      this.copyTimer = setTimeout(() => {
        this.copiedKey.set(null);
      }, 2500);
    } catch {
      // Clipboard may be unavailable in restricted contexts; user can copy manually.
    }
  }

  private mapPublicLoadError(error: unknown): PublicLoadError {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 404) {
        return {
          status: 404,
          title: 'Link de assinatura inválido ou revogado',
          detail:
            'Link de assinatura inválido ou revogado. Verifique se o endereço está completo ou solicite um novo link ao locador.',
          canRetry: false,
        };
      }

      if (error.status === 410) {
        const body =
          typeof error.error === 'object' && error.error !== null
            ? (error.error as Record<string, unknown>)
            : null;
        const rawText = [body?.['type'], body?.['title'], body?.['detail']]
          .filter((v): v is string => typeof v === 'string')
          .join(' ');

        if (/cancel/i.test(rawText)) {
          return {
            status: 410,
            title: 'Envelope cancelado',
            detail: 'Este envelope de assinatura foi cancelado pelo locador.',
            canRetry: false,
          };
        }

        return {
          status: 410,
          title: 'Link de assinatura expirado',
          detail: 'Este link de assinatura expirou. Solicite um novo envio ao locador.',
          canRetry: false,
        };
      }
    }

    const mapped = mapSignatureError(error);
    return {
      status: mapped.status,
      title: mapped.title,
      detail: mapped.detail,
      canRetry: mapped.status !== 404 && mapped.status !== 410,
    };
  }
}
