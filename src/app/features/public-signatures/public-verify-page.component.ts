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
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Subscription, distinctUntilChanged, finalize, map } from 'rxjs';
import { PublicSignatureApiService } from '../../core/signatures/public-signature-api.service';
import { mapSignatureError } from '../../core/signatures/signature-error.util';
import { PublicVerifyResponse } from '../../core/signatures/signature.models';
import {
  computeBlobSha256Hex,
  signatureDocumentTypeLabel,
  signatureEnvelopeStatusBadge,
  signatureSignedViaLabel,
  signatureSignerRoleLabel,
  signatureSignerStatusBadge,
  signatureTsaStatusBadge,
} from '../../core/signatures/signature.utils';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { PublicSignatureLayoutComponent } from './public-signature-layout.component';

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;
export const MAX_VERIFY_PDF_BYTES = 15 * 1024 * 1024; // 15 MiB

interface VerifyErrorState {
  kind: 'not_found' | 'bad_request' | 'rate_limited' | 'generic';
  title: string;
  detail: string;
}

@Component({
  selector: 'km-public-verify-page',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SkeletonModule,
    TableModule,
    KmStatusPillComponent,
    PublicSignatureLayoutComponent,
  ],
  templateUrl: './public-verify-page.component.html',
  styleUrl: './public-verify-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicVerifyPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly publicSignatureApi = inject(PublicSignatureApiService);
  private readonly destroyRef = inject(DestroyRef);

  private verifySub: Subscription | null = null;
  private lastQueriedHash: string | null = null;

  protected readonly hashInput = signal('');
  protected readonly hashInputError = signal<string | null>(null);
  protected readonly dragActive = signal(false);
  protected readonly hashingFile = signal(false);
  protected readonly selectedFileName = signal<string | null>(null);
  protected readonly fileError = signal<string | null>(null);

  protected readonly loading = signal(false);
  protected readonly queriedHash = signal<string | null>(null);
  protected readonly result = signal<PublicVerifyResponse | null>(null);
  protected readonly verifyError = signal<VerifyErrorState | null>(null);

  protected readonly signatureDocumentTypeLabel = signatureDocumentTypeLabel;
  protected readonly signatureEnvelopeStatusBadge = signatureEnvelopeStatusBadge;
  protected readonly signatureSignerRoleLabel = signatureSignerRoleLabel;
  protected readonly signatureSignerStatusBadge = signatureSignerStatusBadge;
  protected readonly signatureSignedViaLabel = signatureSignedViaLabel;
  protected readonly signatureTsaStatusBadge = signatureTsaStatusBadge;

  protected readonly matchedHashTarget = computed<'final' | 'original' | null>(() => {
    const res = this.result();
    const queried = this.queriedHash()?.toLowerCase();
    if (!res || !queried) {
      return null;
    }
    if (res.final_sha256 && res.final_sha256.toLowerCase() === queried) {
      return 'final';
    }
    if (res.original_sha256.toLowerCase() === queried) {
      return 'original';
    }
    return null;
  });

  protected readonly isHashInputValid = computed(() =>
    SHA256_HEX_REGEX.test(this.hashInput().trim()),
  );

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('hash')?.trim() ?? ''),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((routeHash) => {
        if (!routeHash) {
          return;
        }
        const normalized = routeHash.toLowerCase();
        this.hashInput.set(normalized);
        if (normalized === this.lastQueriedHash) {
          return;
        }
        if (!SHA256_HEX_REGEX.test(normalized)) {
          this.hashInputError.set(
            'Hash SHA-256 inválido. Informe exatamente 64 caracteres hexadecimais (0-9, a-f).',
          );
          this.result.set(null);
          this.verifyError.set({
            kind: 'bad_request',
            title: 'Hash SHA-256 malformado',
            detail:
              'O código informado na URL não é um hash SHA-256 válido (deve conter exatamente 64 caracteres hexadecimais).',
          });
          return;
        }
        this.runVerification(normalized, false);
      });

    this.destroyRef.onDestroy(() => {
      this.verifySub?.unsubscribe();
    });
  }

  protected onHashInputChange(value: string): void {
    this.hashInput.set(value);
    if (this.hashInputError()) {
      this.hashInputError.set(null);
    }
  }

  protected submitManualHash(event?: Event): void {
    event?.preventDefault();
    const normalized = this.hashInput().trim().toLowerCase();
    this.fileError.set(null);
    this.selectedFileName.set(null);

    if (!SHA256_HEX_REGEX.test(normalized)) {
      this.hashInputError.set(
        'Hash SHA-256 inválido. Informe exatamente 64 caracteres hexadecimais (0-9, a-f).',
      );
      return;
    }

    this.hashInputError.set(null);
    this.hashInput.set(normalized);
    this.runVerification(normalized, true);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(false);
  }

  protected async onFileDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragActive.set(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      await this.processLocalPdfFile(file);
    }
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0] ?? null;
    if (inputEl) {
      inputEl.value = '';
    }
    if (file) {
      await this.processLocalPdfFile(file);
    }
  }

  protected async processLocalPdfFile(file: File): Promise<void> {
    this.fileError.set(null);
    this.hashInputError.set(null);

    const isPdf =
      file.type === 'application/pdf' || file.name.trim().toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      this.fileError.set('Selecione apenas arquivos no formato PDF (.pdf).');
      return;
    }

    if (file.size === 0) {
      this.fileError.set('O arquivo PDF selecionado está vazio.');
      return;
    }

    if (file.size > MAX_VERIFY_PDF_BYTES) {
      this.fileError.set('O arquivo excede o limite máximo de 15 MiB para verificação local.');
      return;
    }

    this.hashingFile.set(true);
    this.selectedFileName.set(file.name);

    try {
      const computedHex = await computeBlobSha256Hex(file);
      this.hashInput.set(computedHex);
      this.runVerification(computedHex, true);
    } catch {
      this.fileError.set(
        'Não foi possível calcular o hash SHA-256 localmente neste navegador. Informe o hash manualmente.',
      );
    } finally {
      this.hashingFile.set(false);
    }
  }

  private runVerification(hash: string, syncUrl: boolean): void {
    this.lastQueriedHash = hash;
    this.queriedHash.set(hash);
    this.loading.set(true);
    this.result.set(null);
    this.verifyError.set(null);

    if (syncUrl) {
      void this.router.navigate(['/verify', hash], { replaceUrl: true }).catch(() => undefined);
    }

    this.verifySub?.unsubscribe();
    this.verifySub = this.publicSignatureApi
      .verifyByHash(hash)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => {
          this.result.set(res);
        },
        error: (err: unknown) => {
          this.verifyError.set(this.mapVerifyError(err));
        },
      });
  }

  private mapVerifyError(error: unknown): VerifyErrorState {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 404) {
        return {
          kind: 'not_found',
          title: 'Documento não encontrado ou alterado',
          detail:
            'Documento não encontrado ou alterado. O hash SHA-256 informado não corresponde a nenhum documento registrado na plataforma. Qualquer alteração de 1 byte no arquivo invalida o hash.',
        };
      }

      if (error.status === 400) {
        return {
          kind: 'bad_request',
          title: 'Hash SHA-256 inválido',
          detail:
            'O hash informado é inválido. Informe exatamente 64 caracteres hexadecimais (0-9, a-f).',
        };
      }
    }

    const mapped = mapSignatureError(error);
    return {
      kind: mapped.kind === 'rate_limited' ? 'rate_limited' : 'generic',
      title: mapped.title,
      detail: mapped.detail,
    };
  }
}
