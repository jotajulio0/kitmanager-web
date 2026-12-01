import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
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
import { parseProblemDetail } from '../../../core/api/problem-detail.util';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { sanitizeFilenameSegment, triggerBlobDownload } from '../../../core/utils/download.util';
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
  protected readonly chargeError = signal<string | null>(null);
  protected readonly downloadingReceipt = signal(false);
  protected readonly copiedField = signal<'pix' | 'barcode' | null>(null);

  protected readonly itemLabel = portalInvoiceItemLabel;
  protected readonly paymentMethodLabel = portalPaymentMethodLabel;
  protected readonly billingTypeLabel = portalBillingTypeLabel;

  protected readonly billingTypeOptions: BillingTypeOption[] = [
    { label: 'Pix', value: 'PIX' },
    { label: 'Boleto', value: 'BOLETO' },
    { label: 'Pix ou Boleto', value: 'UNDEFINED' },
  ];

  protected readonly organizationName = computed(
    () => this.portalAuthStore.tenantProfile()?.organizationName || 'o proprietário'
  );

  protected readonly isPayable = computed(() => {
    const status = this.invoice()?.status;
    return status === 'PENDING' || status === 'OVERDUE';
  });

  protected readonly activeCharge = computed<PortalChargeDetail | null>(
    () => this.invoice()?.active_charge ?? null
  );

  protected readonly pixQrImageSrc = computed<string | null>(() => {
    const raw = this.activeCharge()?.pix_qr_code_image_base64?.trim();
    if (!raw) {
      return null;
    }
    if (raw.startsWith('data:image/')) {
      return raw;
    }
    return `data:image/png;base64,${raw}`;
  });

  private detailSub: Subscription | null = null;

  constructor() {
    effect(() => {
      const isVisible = this.visible();
      const id = this.invoiceId();
      const preview = this.initialInvoice();

      untracked(() => {
        if (!isVisible || !id) {
          this.detailSub?.unsubscribe();
          return;
        }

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
        next: (charge) => {
          const updated: PortalInvoiceResponse = {
            ...current,
            active_charge: charge,
          };
          this.invoice.set(updated);
          this.invoiceUpdated.emit(updated);
          this.messageService.add({
            severity: 'success',
            summary: '2ª via pronta para pagamento',
            detail: 'Os dados de Pix e/ou Boleto foram carregados com sucesso.',
          });
        },
        error: (err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 422) {
            this.onlinePaymentDisabled.set(true);
            return;
          }
          this.chargeError.set(parseProblemDetail(err).detail);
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

  private fetchInvoiceDetail(id: string): void {
    this.detailSub?.unsubscribe();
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
