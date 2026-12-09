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
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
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
import { SignatureApiService } from '../../core/signatures/signature-api.service';
import {
  MappedSignatureError,
  mapSignatureError,
  mapSignatureErrorAsync,
} from '../../core/signatures/signature-error.util';
import {
  EnvelopeResponse,
  EventResponse,
  RegenerateSignerLinkResponse,
  RequestOTPResponse,
  SignDocumentRequest,
  SignatureActorType,
  SignatureDocumentVersion,
  SignerResponse,
} from '../../core/signatures/signature.models';
import {
  ManagedBlobUrl,
  downloadSignaturePdfBlob,
  signatureDocumentTypeLabel,
  signatureEnvelopeStatusBadge,
  signatureEventTypeLabel,
  signatureSignedViaLabel,
  signatureSignerRoleLabel,
  signatureSignerStatusBadge,
  signatureTsaStatusBadge,
} from '../../core/signatures/signature.utils';
import { sanitizeFilenameSegment } from '../../core/utils/download.util';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';
import { SignatureSigningFormComponent } from '../../shared/components/signature-signing-form/signature-signing-form.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';

const ACTOR_TYPE_LABELS: Readonly<Record<SignatureActorType, string>> = {
  STAFF: 'Equipe Administrativa',
  PORTAL: 'Portal do Inquilino',
  PUBLIC_SIGNER: 'Signatário (Link Público)',
  SYSTEM: 'Sistema',
};

@Component({
  selector: 'km-signature-detail-page',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    DialogModule,
    SkeletonModule,
    TextareaModule,
    HasRoleDirective,
    KmPageHeaderComponent,
    KmStatusPillComponent,
    SignatureSigningFormComponent,
  ],
  templateUrl: './signature-detail-page.component.html',
  styleUrl: './signature-detail-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignatureDetailPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly signatureApi = inject(SignatureApiService);
  private readonly messageService = inject(MessageService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  private readonly previewBlobManager = new ManagedBlobUrl(this.destroyRef);
  private actionSub: Subscription | null = null;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly loading = signal(true);
  protected readonly error = signal<MappedSignatureError | null>(null);
  protected readonly envelope = signal<EnvelopeResponse | null>(null);
  protected readonly activeEnvelopeId = signal<string | null>(null);

  protected readonly downloadingVersion = signal<SignatureDocumentVersion | null>(null);
  protected readonly previewVisible = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly previewVersion = signal<SignatureDocumentVersion>('original');
  protected readonly previewSafeUrl = signal<SafeResourceUrl | null>(null);

  protected readonly signingPanelOpen = signal(false);
  protected readonly retryingSeal = signal(false);
  protected readonly regeneratingSignerId = signal<string | null>(null);
  protected readonly regeneratedLink = signal<{
    signerName: string;
    data: RegenerateSignerLinkResponse;
  } | null>(null);

  protected readonly cancelDialogVisible = signal(false);
  protected readonly cancelReason = signal('');
  protected readonly canceling = signal(false);
  protected readonly cancelError = signal<MappedSignatureError | null>(null);

  protected readonly copiedKey = signal<string | null>(null);

  protected readonly signatureDocumentTypeLabel = signatureDocumentTypeLabel;
  protected readonly signatureEnvelopeStatusBadge = signatureEnvelopeStatusBadge;
  protected readonly signatureSignerRoleLabel = signatureSignerRoleLabel;
  protected readonly signatureSignerStatusBadge = signatureSignerStatusBadge;
  protected readonly signatureSignedViaLabel = signatureSignedViaLabel;
  protected readonly signatureTsaStatusBadge = signatureTsaStatusBadge;
  protected readonly signatureEventTypeLabel = signatureEventTypeLabel;

  protected readonly signers = computed<readonly SignerResponse[]>(
    () => this.envelope()?.signers ?? [],
  );

  protected readonly sortedEvents = computed<readonly EventResponse[]>(() => {
    const events = this.envelope()?.events ?? [];
    return [...events].sort((a, b) => a.created_at.localeCompare(b.created_at));
  });

  protected readonly pendingLandlordSigner = computed<SignerResponse | null>(() => {
    const env = this.envelope();
    if (!env || env.status !== 'PENDING') {
      return null;
    }
    return env.signers?.find((s) => s.role === 'LANDLORD' && s.status === 'PENDING') ?? null;
  });

  protected readonly verifyRoutePath = computed<string | null>(() => {
    const env = this.envelope();
    if (!env) {
      return null;
    }
    const hash = env.final_sha256 || env.original_sha256;
    return hash ? `/verify/${hash}` : null;
  });

  protected readonly verifyFullUrl = computed<string | null>(() => {
    const env = this.envelope();
    if (!env) {
      return null;
    }
    if (env.verify_url && /^https?:\/\//i.test(env.verify_url)) {
      return env.verify_url;
    }
    const routePath = this.verifyRoutePath();
    if (!routePath) {
      return null;
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}${routePath}`;
    }
    return routePath;
  });

  protected readonly requestLandlordOtpFn = computed<(() => Observable<RequestOTPResponse>) | null>(
    () => {
      const id = this.envelope()?.id;
      if (!id) {
        return null;
      }
      return () => this.signatureApi.requestStaffOtp(id);
    },
  );

  protected readonly signAsLandlordFn = computed<
    ((req: SignDocumentRequest) => Observable<EnvelopeResponse>) | null
  >(() => {
    const id = this.envelope()?.id;
    if (!id) {
      return null;
    }
    return (req: SignDocumentRequest) => this.signatureApi.signAsStaff(id, req);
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
          this.signingPanelOpen.set(false);
          this.closePreview();
        }),
        switchMap((id) =>
          this.signatureApi.getEnvelope(id).pipe(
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
      this.actionSub?.unsubscribe();
      this.previewBlobManager.revoke();
      if (this.copyTimer) {
        clearTimeout(this.copyTimer);
      }
    });
  }

  protected actorTypeLabel(actorType: SignatureActorType): string {
    return ACTOR_TYPE_LABELS[actorType] ?? actorType;
  }

  protected refreshEnvelope(): void {
    const id = this.activeEnvelopeId();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.actionSub?.unsubscribe();
    this.actionSub = this.signatureApi
      .getEnvelope(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (env) => this.envelope.set(env),
        error: (err: unknown) => this.error.set(mapSignatureError(err)),
      });
  }

  protected downloadPdf(version: SignatureDocumentVersion): void {
    const env = this.envelope();
    if (!env || this.downloadingVersion()) {
      return;
    }
    this.downloadingVersion.set(version);
    this.signatureApi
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
            severity: 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  protected openPreview(version: SignatureDocumentVersion): void {
    const env = this.envelope();
    if (!env) {
      return;
    }
    this.previewVersion.set(version);
    this.previewVisible.set(true);
    this.previewLoading.set(true);
    this.previewSafeUrl.set(null);
    this.previewBlobManager.revoke();

    this.signatureApi
      .downloadDocument(env.id, version)
      .pipe(finalize(() => this.previewLoading.set(false)))
      .subscribe({
        next: (blob) => {
          const url = this.previewBlobManager.replace(blob);
          if (url.startsWith('blob:')) {
            this.previewSafeUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
          }
        },
        error: async (err: unknown) => {
          const mapped = await mapSignatureErrorAsync(err);
          this.previewVisible.set(false);
          this.messageService.add({
            severity: 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  protected closePreview(): void {
    this.previewVisible.set(false);
    this.previewSafeUrl.set(null);
    this.previewBlobManager.revoke();
  }

  protected toggleSigningPanel(): void {
    this.signingPanelOpen.update((open) => !open);
  }

  protected onLandlordSigned(): void {
    this.signingPanelOpen.set(false);
    this.messageService.add({
      severity: 'success',
      summary: 'Documento assinado',
      detail: 'Sua assinatura como locador foi registrada com sucesso.',
    });
    this.refreshEnvelope();
  }

  protected confirmRegenerateLink(signer: SignerResponse): void {
    const env = this.envelope();
    if (!env) {
      return;
    }

    this.confirmationService.confirm({
      header: 'Gerar novo link público de assinatura',
      message: `Deseja gerar um novo link público para ${signer.full_name}? O link anterior será invalidado imediatamente.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Gerar novo link',
      rejectLabel: 'Cancelar',
      accept: () => {
        this.regeneratingSignerId.set(signer.id);
        this.signatureApi
          .regenerateSignerLink(env.id, signer.id)
          .pipe(finalize(() => this.regeneratingSignerId.set(null)))
          .subscribe({
            next: (res) => {
              this.regeneratedLink.set({ signerName: signer.full_name, data: res });
              this.messageService.add({
                severity: 'success',
                summary: 'Novo link gerado',
                detail: 'O link anterior foi invalidado. Copie o novo link agora.',
              });
              this.refreshEnvelope();
            },
            error: (err: unknown) => {
              const mapped = mapSignatureError(err);
              this.messageService.add({
                severity: 'error',
                summary: mapped.title,
                detail: mapped.detail,
              });
            },
          });
      },
    });
  }

  protected retrySealing(): void {
    const env = this.envelope();
    if (!env || this.retryingSeal()) {
      return;
    }

    this.retryingSeal.set(true);
    this.signatureApi
      .retrySealing(env.id)
      .pipe(finalize(() => this.retryingSeal.set(false)))
      .subscribe({
        next: (updated) => {
          this.envelope.set(updated);
          this.messageService.add({
            severity: 'success',
            summary: 'Selagem reenviada',
            detail:
              updated.status === 'COMPLETED'
                ? 'O documento foi selado e concluído com sucesso.'
                : 'A tentativa de selagem criptográfica foi solicitada.',
          });
        },
        error: (err: unknown) => {
          const mapped = mapSignatureError(err);
          this.messageService.add({
            severity: 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  protected openCancelDialog(): void {
    this.cancelReason.set('');
    this.cancelError.set(null);
    this.cancelDialogVisible.set(true);
  }

  protected submitCancel(): void {
    const env = this.envelope();
    if (!env || this.canceling()) {
      return;
    }

    this.canceling.set(true);
    this.cancelError.set(null);
    const trimmed = this.cancelReason().trim();

    this.signatureApi
      .cancelEnvelope(env.id, trimmed ? { reason: trimmed } : {})
      .pipe(finalize(() => this.canceling.set(false)))
      .subscribe({
        next: (updated) => {
          this.envelope.set(updated);
          this.cancelDialogVisible.set(false);
          this.signingPanelOpen.set(false);
          this.messageService.add({
            severity: 'success',
            summary: 'Envelope cancelado',
            detail: 'O envelope foi cancelado e todos os links públicos foram invalidados.',
          });
        },
        error: (err: unknown) => {
          this.cancelError.set(mapSignatureError(err));
        },
      });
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
      this.messageService.add({
        severity: 'warn',
        summary: 'Não foi possível copiar',
        detail: 'Copie o conteúdo manualmente.',
      });
    }
  }
}
