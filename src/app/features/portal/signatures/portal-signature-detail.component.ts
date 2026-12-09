import { DatePipe } from '@angular/common';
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
import { MessageService } from 'primeng/api';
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
import { PortalSignatureApiService } from '../../../core/signatures/portal-signature-api.service';
import {
  MappedSignatureError,
  mapSignatureError,
  mapSignatureErrorAsync,
} from '../../../core/signatures/signature-error.util';
import {
  PortalEnvelopeResponse,
  RequestOTPResponse,
  SignDocumentRequest,
  SignatureDocumentVersion,
} from '../../../core/signatures/signature.models';
import {
  ManagedBlobUrl,
  downloadSignaturePdfBlob,
  signatureDocumentTypeLabel,
  signatureEnvelopeStatusBadge,
  signatureSignerRoleLabel,
  signatureSignerStatusBadge,
  signatureTsaStatusBadge,
} from '../../../core/signatures/signature.utils';
import { sanitizeFilenameSegment } from '../../../core/utils/download.util';
import { SignatureSigningFormComponent } from '../../../shared/components/signature-signing-form/signature-signing-form.component';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';

@Component({
  selector: 'km-portal-signature-detail',
  imports: [
    DatePipe,
    RouterLink,
    ButtonModule,
    SkeletonModule,
    KmStatusPillComponent,
    SignatureSigningFormComponent,
  ],
  templateUrl: './portal-signature-detail.component.html',
  styleUrl: './portal-signature-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalSignatureDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly portalSignatureApi = inject(PortalSignatureApiService);
  private readonly messageService = inject(MessageService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  private readonly previewBlobManager = new ManagedBlobUrl(this.destroyRef);
  private refreshSub: Subscription | null = null;
  private previewSub: Subscription | null = null;
  private downloadSub: Subscription | null = null;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly loading = signal(true);
  protected readonly error = signal<MappedSignatureError | null>(null);
  protected readonly envelope = signal<PortalEnvelopeResponse | null>(null);
  protected readonly activeEnvelopeId = signal<string | null>(null);

  protected readonly justSignedSuccess = signal(false);
  protected readonly previewOpen = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly previewError = signal<MappedSignatureError | null>(null);
  protected readonly previewSafeUrl = signal<SafeResourceUrl | null>(null);
  protected readonly downloadingVersion = signal<SignatureDocumentVersion | null>(null);
  protected readonly copiedKey = signal<string | null>(null);

  protected readonly signatureDocumentTypeLabel = signatureDocumentTypeLabel;
  protected readonly signatureEnvelopeStatusBadge = signatureEnvelopeStatusBadge;
  protected readonly signatureSignerRoleLabel = signatureSignerRoleLabel;
  protected readonly signatureSignerStatusBadge = signatureSignerStatusBadge;
  protected readonly signatureTsaStatusBadge = signatureTsaStatusBadge;

  protected readonly canSignNow = computed(() => {
    const env = this.envelope();
    return Boolean(env && env.status === 'PENDING' && env.my_status === 'PENDING');
  });

  protected readonly isWaitingOthersOrSealing = computed(() => {
    const env = this.envelope();
    return Boolean(
      env && env.my_status === 'SIGNED' && (env.status === 'PENDING' || env.status === 'SEALING'),
    );
  });

  protected readonly isCompletedAndReady = computed(() => {
    const env = this.envelope();
    return Boolean(env && env.status === 'COMPLETED' && env.signed_pdf_ready);
  });

  protected readonly isClosed = computed(() => {
    const env = this.envelope();
    return Boolean(env && (env.status === 'CANCELED' || env.status === 'EXPIRED'));
  });

  protected readonly requestOtpFn = computed<(() => Observable<RequestOTPResponse>) | null>(() => {
    const id = this.envelope()?.id;
    if (!id) {
      return null;
    }
    return () => this.portalSignatureApi.requestOtp(id);
  });

  protected readonly signDocumentFn = computed<
    ((req: SignDocumentRequest) => Observable<PortalEnvelopeResponse>) | null
  >(() => {
    const id = this.envelope()?.id;
    if (!id) {
      return null;
    }
    return (req: SignDocumentRequest) => this.portalSignatureApi.signDocument(id, req);
  });

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('id')?.trim() ?? ''),
        filter((id) => id.length > 0),
        distinctUntilChanged(),
        tap((id) => {
          this.activeEnvelopeId.set(id);
          this.loading.set(true);
          this.error.set(null);
          this.justSignedSuccess.set(false);
          this.closePreview();
        }),
        switchMap((id) =>
          this.portalSignatureApi.getEnvelope(id).pipe(
            catchError((err: unknown) => {
              this.error.set(mapSignatureError(err));
              this.envelope.set(null);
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

  protected refreshStatus(): void {
    const id = this.activeEnvelopeId();
    if (!id || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.refreshSub?.unsubscribe();
    this.refreshSub = this.portalSignatureApi
      .getEnvelope(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (env) => this.envelope.set(env),
        error: (err: unknown) => this.error.set(mapSignatureError(err)),
      });
  }

  protected loadPdfPreview(): void {
    const env = this.envelope();
    if (!env || this.previewLoading()) {
      return;
    }

    const version: SignatureDocumentVersion = env.signed_pdf_ready ? 'signed' : 'original';
    this.previewOpen.set(true);
    this.previewLoading.set(true);
    this.previewError.set(null);
    this.previewSafeUrl.set(null);
    this.previewBlobManager.revoke();

    this.previewSub?.unsubscribe();
    this.previewSub = this.portalSignatureApi
      .downloadDocument(env.id, version)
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

  protected downloadPdf(version: SignatureDocumentVersion): void {
    const env = this.envelope();
    if (!env || this.downloadingVersion()) {
      return;
    }

    this.downloadingVersion.set(version);
    this.downloadSub?.unsubscribe();
    this.downloadSub = this.portalSignatureApi
      .downloadDocument(env.id, version)
      .pipe(finalize(() => this.downloadingVersion.set(null)))
      .subscribe({
        next: (blob) => {
          const slug = sanitizeFilenameSegment(env.title) || env.id.slice(0, 8);
          const suffix = version === 'signed' ? 'assinado' : 'original';
          downloadSignaturePdfBlob(blob, `${slug}-${suffix}.pdf`);
        },
        error: async (err: unknown) => {
          const mapped = await mapSignatureErrorAsync(err);
          this.messageService.add({
            severity: mapped.kind === 'rate_limited' ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  protected onSigned(response: unknown): void {
    const updated = response as PortalEnvelopeResponse | null;
    if (updated && typeof updated === 'object' && 'id' in updated) {
      this.envelope.set(updated);
    }
    this.justSignedSuccess.set(true);
    this.messageService.add({
      severity: 'success',
      summary: 'Assinatura registrada',
      detail: 'Sua assinatura eletrônica foi confirmada com sucesso.',
    });
  }

  protected async copyHash(key: string, hash: string | null | undefined): Promise<void> {
    if (!hash || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return;
    }
    try {
      await navigator.clipboard.writeText(hash);
      this.copiedKey.set(key);
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }
      this.copyTimer = setTimeout(() => {
        this.copiedKey.set(null);
      }, 2500);
    } catch {
      this.messageService.add({
        severity: 'warn',
        summary: 'Não foi possível copiar',
        detail: 'Selecione o código manualmente para copiar.',
      });
    }
  }
}
