import { DatePipe } from '@angular/common';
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
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { Subscription, finalize } from 'rxjs';
import {
  PaymentBillingType,
  PortalChargeDetail,
  PortalInvoiceResponse,
} from '../../../core/api/api-types';
import { MappedPaymentError, mapPaymentError } from '../../../core/api/payment-error.util';
import { parseProblemDetail } from '../../../core/api/problem-detail.util';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { sanitizeFilenameSegment, triggerBlobDownload } from '../../../core/utils/download.util';
import {
  buildSafePixQrDataUrl,
  sanitizeExternalHttpsUrl,
} from '../../../core/utils/payment-security.util';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../../shared/pipes/cents-to-brl.pipe';
import {
  PortalService,
  portalBillingTypeLabel,
  portalInvoiceItemLabel,
  portalPaymentMethodLabel,
} from '../portal.service';

interface BillingTypeOption {
  label: string;
  value: PaymentBillingType;
}

@Component({
  selector: 'km-portal-invoice-drawer',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    DrawerModule,
    SelectButtonModule,
    SkeletonModule,
    CentsToBrlPipe,
    KmStatusPillComponent,
  ],
  templateUrl: './portal-invoice-drawer.component.html',
  styleUrl: './portal-invoice-drawer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalInvoiceDrawerComponent {
  private readonly portalService = inject(PortalService);
  private readonly portalAuthStore = inject(PortalAuthStore);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = input<boolean>(false);
  readonly invoiceId = input<string | null>(null);
  readonly initialInvoice = input<PortalInvoiceResponse | null>(null);

  readonly visibleChange = output<boolean>();
  readonly invoiceUpdated = output<PortalInvoiceResponse>();

  protected readonly loading = signal(false);
  protected readonly invoice = signal<PortalInvoiceResponse | null>(null);
  protected readonly billingType = signal<PaymentBillingType>('PIX');
  protected readonly issuingCharge = signal(false);
  protected readonly onlinePaymentDisabled = signal(false);
  protected readonly chargeError = signal<MappedPaymentError | null>(null);
  protected readonly downloadingReceipt = signal(false);
  protected readonly copiedField = signal<'pix' | 'barcode' | null>(null);

  protected readonly itemLabel = portalInvoiceItemLabel;
  protected readonly paymentMethodLabel = portalPaymentMethodLabel;
  protected readonly billingTypeLabel = portalBillingTypeLabel;

  protected readonly billingTypeOptions: BillingTypeOption[] = [
    { label: 'Pix', value: 'PIX' },
    { label: 'Boleto', value: 'BOLETO' },
  ];

  protected readonly organizationName = computed(
    () => this.portalAuthStore.tenantProfile()?.organizationName || 'o proprietário',
  );

  protected readonly isPayable = computed(() => {
    const status = this.invoice()?.status;
    return status === 'PENDING' || status === 'OVERDUE';
  });

  protected readonly hasOverduePenalties = computed(() => {
    const inv = this.invoice();
    return Boolean(inv && (inv.fine_cents > 0 || inv.interest_cents > 0));
  });

  protected readonly activeCharge = computed<PortalChargeDetail | null>(
    () => this.invoice()?.active_charge ?? null,
  );

  protected readonly isPixExpired = computed(() => {
    const expiresAt = this.activeCharge()?.pix_expires_at;
    if (!expiresAt) {
      return false;
    }
    const ts = new Date(expiresAt).getTime();
    return Number.isFinite(ts) && ts <= Date.now();
  });

  protected readonly needsSmartReissue = computed(() => {
    const inv = this.invoice();
    const charge = this.activeCharge();
    if (!inv || !charge || !this.isPayable()) {
      return false;
    }
    if (this.isPixExpired()) {
      return true;
    }
    if (inv.status === 'OVERDUE' && charge.amount_cents !== inv.total_due_cents) {
      return true;
    }
    return false;
  });

  protected readonly pixQrImageSrc = computed<string | null>(() =>
    buildSafePixQrDataUrl(this.activeCharge()?.pix_qr_code_image_base64),
  );

  protected readonly safeInvoiceUrl = computed<string | null>(() =>
    sanitizeExternalHttpsUrl(this.activeCharge()?.invoice_url),
  );

  protected readonly safeBankSlipUrl = computed<string | null>(() =>
    sanitizeExternalHttpsUrl(this.activeCharge()?.bank_slip_url),
  );

  private detailSub: Subscription | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelInFlightDetail();
    });

    effect((onCleanup) => {
      // Track ONLY primitive drawer visibility & invoice ID.
      // Never track `initialInvoice()` here: emitting `invoiceUpdated` back to
      // the parent updates `[initialInvoice]` with a new object reference, which
      // would otherwise cause an infinite GET /portal/invoices/{id} loop.
      const isVisible = this.visible();
      const id = this.invoiceId();

      untracked(() => {
        if (!isVisible || !id) {
          this.cancelInFlightDetail();
          return;
        }

        const preview = this.initialInvoice();
        this.onlinePaymentDisabled.set(false);
        this.chargeError.set(null);
        this.copiedField.set(null);
        if (preview && preview.id === id) {
          this.invoice.set(preview);
        } else {
          this.invoice.set(null);
        }

        this.fetchInvoiceDetail(id);
      });

      onCleanup(() => {
        this.cancelInFlightDetail();
      });
    });
  }

  protected onDrawerVisibleChange(nextVisible: boolean): void {
    this.visibleChange.emit(nextVisible);
  }

  protected issueCharge(): void {
    const current = this.invoice();
    if (!current || !this.isPayable() || this.issuingCharge()) {
      return;
    }

    this.issuingCharge.set(true);
    this.onlinePaymentDisabled.set(false);
    this.chargeError.set(null);

    this.portalService
      .issueSecondCopyCharge(current.id, this.billingType())
      .pipe(finalize(() => this.issuingCharge.set(false)))
      .subscribe({
        next: ({ charge, created }) => {
          const updated: PortalInvoiceResponse = {
            ...current,
            active_charge: charge,
          };
          this.invoice.set(updated);
          this.invoiceUpdated.emit(updated);
          this.copiedField.set(null);

          this.messageService.add({
            severity: 'success',
            summary: created
              ? '2ª via atualizada pronta para pagamento'
              : '2ª via pronta para pagamento',
            detail: created
              ? 'Os dados de pagamento foram gerados com o valor atualizado.'
              : 'Os dados de Pix e/ou Boleto foram carregados com sucesso.',
          });

          if (created && charge.amount_cents !== current.total_due_cents) {
            this.fetchInvoiceDetail(current.id);
          }
        },
        error: (err: unknown) => {
          const mapped = mapPaymentError(err, 'portal-charge');
          if (mapped.kind === 'not_configured') {
            this.onlinePaymentDisabled.set(true);
            return;
          }

          this.chargeError.set(mapped);
          if (mapped.kind === 'rate_limited') {
            this.messageService.add({
              severity: 'warn',
              summary: mapped.title,
              detail: mapped.detail,
            });
          } else if (mapped.kind === 'invoice_not_chargeable') {
            this.fetchInvoiceDetail(current.id);
          }
        },
      });
  }

  protected copyText(value: string | undefined, kind: 'pix' | 'barcode'): void {
    if (!value) {
      return;
    }

    const label = kind === 'pix' ? 'Código Pix copiado' : 'Linha digitável copiada';
    const detail =
      kind === 'pix'
        ? 'Cole no aplicativo do seu banco na opção Pix Copia e Cola.'
        : 'Cole no aplicativo do seu banco para pagar o boleto.';

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value).then(() => {
        this.copiedField.set(kind);
        this.messageService.add({ severity: 'success', summary: label, detail });
      });
      return;
    }

    this.copiedField.set(kind);
    this.messageService.add({ severity: 'success', summary: label, detail });
  }

  protected downloadReceipt(): void {
    const current = this.invoice();
    if (!current || current.status !== 'PAID' || this.downloadingReceipt()) {
      return;
    }

    this.downloadingReceipt.set(true);
    this.portalService
      .downloadReceiptPdf(current.id)
      .pipe(finalize(() => this.downloadingReceipt.set(false)))
      .subscribe({
        next: (blob) => {
          const unitSeg = sanitizeFilenameSegment(current.unit_identifier) || 'unidade';
          const refSeg = current.reference_month.slice(0, 7);
          triggerBlobDownload(blob, `recibo-${unitSeg}-${refSeg}.pdf`);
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

  private cancelInFlightDetail(): void {
    this.detailSub?.unsubscribe();
    this.detailSub = null;
  }

  private fetchInvoiceDetail(id: string): void {
    this.cancelInFlightDetail();
    this.loading.set(true);

    this.detailSub = this.portalService
      .getInvoice(id)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (full) => {
          this.invoice.set(full);
          this.invoiceUpdated.emit(full);
        },
        error: () => {
          // Global errorInterceptor already surfaces non-skipped errors cleanly.
        },
      });
  }
}
