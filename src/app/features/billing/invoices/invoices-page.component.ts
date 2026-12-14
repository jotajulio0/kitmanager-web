import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Subscription, catchError, finalize, forkJoin, of } from 'rxjs';
import {
  AddInvoiceItemRequest,
  InvoiceChargeResponse,
  InvoiceResponse,
  InvoiceStatus,
  LeaseResponse,
  PaymentBillingType,
  PaymentGatewayConfigResponse,
  PaymentGatewayProvider,
  TenantResponse,
  UnitResponse,
} from '../../../core/api/api-types';
import { MappedPaymentError, mapPaymentError } from '../../../core/api/payment-error.util';
import { parseProblemDetail } from '../../../core/api/problem-detail.util';
import { AuthStore } from '../../../core/auth/auth.store';
import { triggerBlobDownload } from '../../../core/utils/download.util';
import { formatCentsToBrl, parseBrlInputToCents } from '../../../core/utils/money.util';
import {
  buildSafePixQrDataUrl,
  sanitizeExternalHttpsUrl,
} from '../../../core/utils/payment-security.util';
import { buildWhatsAppChargeUrl } from '../../../core/utils/whatsapp.util';
import { KmEmptyStateComponent } from '../../../shared/components/empty-state/km-empty-state.component';
import { KmPageHeaderComponent } from '../../../shared/components/page-header/km-page-header.component';
import { KmPaywallGateComponent } from '../../../shared/components/paywall-gate/km-paywall-gate.component';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';
import { KmBrlMoneyInputDirective } from '../../../shared/directives/brl-money-input.directive';
import { HasRoleDirective } from '../../../shared/directives/has-role.directive';
import { CentsToBrlPipe } from '../../../shared/pipes/cents-to-brl.pipe';
import { LeasesService } from '../../leases/leases.service';
import { PropertiesService } from '../../properties/properties.service';
import { SettingsService, paymentProviderLabel } from '../../settings/settings.service';
import { TenantsService } from '../../tenants/tenants.service';
import { CreateInvoiceDialogComponent } from './create-invoice-dialog.component';
import { DebtAgreementDialogComponent } from './debt-agreement-dialog.component';
import {
  InvoicesService,
  billingTypeLabel,
  invoiceItemTypeLabel,
  paymentMethodLabel,
} from './invoices.service';
import { ManualSettlementDialogComponent } from './manual-settlement-dialog.component';

type InvoiceFilterStatus = 'ALL' | InvoiceStatus;
type AddableItemType = AddInvoiceItemRequest['item_type'];

interface InvoiceRowView {
  invoice: InvoiceResponse;
  unitLabel: string;
  tenantName: string;
  tenantPhone: string;
  fineAndInterestCents: number;
  activeChargeProvider: PaymentGatewayProvider | null;
}

@Component({
  selector: 'km-invoices-page',
  imports: [
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    ButtonModule,
    DatePickerModule,
    DrawerModule,
    InputTextModule,
    SelectModule,
    SelectButtonModule,
    SkeletonModule,
    TableModule,
    HasRoleDirective,
    KmBrlMoneyInputDirective,
    CentsToBrlPipe,
    KmPageHeaderComponent,
    KmPaywallGateComponent,
    KmEmptyStateComponent,
    KmStatusPillComponent,
    CreateInvoiceDialogComponent,
    DebtAgreementDialogComponent,
    ManualSettlementDialogComponent,
  ],
  templateUrl: './invoices-page.component.html',
  styleUrl: './invoices-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoicesPageComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly authStore = inject(AuthStore);
  private readonly invoicesService = inject(InvoicesService);
  private readonly leasesService = inject(LeasesService);
  private readonly propertiesService = inject(PropertiesService);
  private readonly tenantsService = inject(TenantsService);
  private readonly settingsService = inject(SettingsService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  private detailSub: Subscription | null = null;
  private chargeSub: Subscription | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelDrawerRequests();
    });
  }

  protected readonly loading = signal(true);
  protected readonly invoices = signal<readonly InvoiceResponse[]>([]);
  protected readonly leases = signal<readonly LeaseResponse[]>([]);
  protected readonly units = signal<readonly UnitResponse[]>([]);
  protected readonly tenants = signal<readonly TenantResponse[]>([]);
  protected readonly chargeCache = signal<ReadonlyMap<string, InvoiceChargeResponse>>(new Map());
  protected readonly activeGateway = signal<PaymentGatewayConfigResponse | null>(null);

  // Filters
  protected readonly statusFilter = signal<InvoiceFilterStatus>('ALL');
  protected readonly dueWithinDaysFilter = signal<number | null>(null);
  protected readonly referenceMonthDate = signal<Date | null>(null);
  protected readonly searchTerm = signal('');

  // Manual Invoice & Debt Agreement dialogs
  protected readonly createInvoiceDialogVisible = signal(false);
  protected readonly agreementDialogVisible = signal(false);

  // Detail Drawer
  protected readonly drawerVisible = signal(false);
  protected readonly loadingDetail = signal(false);
  protected readonly selectedInvoice = signal<InvoiceResponse | null>(null);
  protected readonly selectedCharge = signal<InvoiceChargeResponse | null>(null);
  protected readonly loadingCharge = signal(false);

  // Add Item inline form
  protected readonly addingItem = signal(false);
  protected readonly addItemError = signal<string | null>(null);

  // Online Payment Charge controls
  protected readonly billingType = signal<PaymentBillingType>('PIX');
  protected readonly issuingCharge = signal(false);
  protected readonly syncingCharge = signal(false);
  protected readonly cancelingCharge = signal(false);
  protected readonly chargeError = signal<MappedPaymentError | null>(null);

  // Manual Settlement & Receipt PDF
  protected readonly settleDialogVisible = signal(false);
  protected readonly downloadingReceipt = signal(false);

  protected readonly invoiceItemTypeLabel = invoiceItemTypeLabel;
  protected readonly paymentMethodLabel = paymentMethodLabel;
  protected readonly billingTypeLabel = billingTypeLabel;
  protected readonly paymentProviderLabel = paymentProviderLabel;

  protected readonly statusOptions = [
    { label: 'Todas', value: 'ALL' as InvoiceFilterStatus },
    { label: 'Pendentes', value: 'PENDING' as InvoiceFilterStatus },
    { label: 'Em atraso', value: 'OVERDUE' as InvoiceFilterStatus },
    { label: 'Pagas', value: 'PAID' as InvoiceFilterStatus },
    { label: 'Renegociadas', value: 'RENEGOTIATED' as InvoiceFilterStatus },
    { label: 'Canceladas', value: 'CANCELED' as InvoiceFilterStatus },
  ];

  protected readonly dueWithinOptions: { label: string; value: number | null }[] = [
    { label: 'Qualquer vencimento', value: null },
    { label: 'Vence em 5 dias', value: 5 },
    { label: 'Vence em 10 dias', value: 10 },
    { label: 'Vence em 30 dias', value: 30 },
  ];

  protected readonly itemTypeOptions: { label: string; value: AddableItemType }[] = [
    { label: 'IPTU', value: 'IPTU' },
    { label: 'Água', value: 'WATER' },
    { label: 'Energia', value: 'ELECTRICITY' },
    { label: 'Extra', value: 'EXTRA' },
    { label: 'Desconto', value: 'DISCOUNT' },
  ];

  protected readonly billingTypeOptions = computed<{ label: string; value: PaymentBillingType }[]>(
    () => {
      const provider = this.activeGateway()?.provider;
      if (provider === 'MERCADO_PAGO') {
        return [
          { label: 'Somente Pix', value: 'PIX' },
          { label: 'Somente Boleto Bancário', value: 'BOLETO' },
        ];
      }
      if (provider === 'ASAAS') {
        return [
          { label: 'Pix ou Boleto', value: 'UNDEFINED' },
          { label: 'Somente Pix', value: 'PIX' },
          { label: 'Somente Boleto Bancário', value: 'BOLETO' },
        ];
      }
      // MANAGER/non-ADMIN cannot query /settings/payment-gateway: default to PIX and label UNDEFINED clearly
      return [
        { label: 'Somente Pix', value: 'PIX' },
        { label: 'Somente Boleto Bancário', value: 'BOLETO' },
        { label: 'Pix ou Boleto (somente Asaas)', value: 'UNDEFINED' },
      ];
    },
  );

  protected readonly addItemForm = this.fb.nonNullable.group({
    item_type: ['WATER' as AddableItemType, [Validators.required]],
    description: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(250)]],
    amount_brl: ['', [Validators.required]],
  });

  protected readonly unitById = computed(() => new Map(this.units().map((u) => [u.id, u])));
  protected readonly tenantById = computed(() => new Map(this.tenants().map((t) => [t.id, t])));

  protected readonly rows = computed<InvoiceRowView[]>(() => {
    const status = this.statusFilter();
    const refDate = this.referenceMonthDate();
    const refPrefix = refDate
      ? `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}`
      : null;
    const term = this.searchTerm().trim().toLowerCase();
    const unitsMap = this.unitById();
    const tenantsMap = this.tenantById();
    const charges = this.chargeCache();

    return this.invoices()
      .filter((inv) => {
        if (status !== 'ALL' && inv.status !== status) {
          return false;
        }
        if (refPrefix && !inv.reference_month.startsWith(refPrefix)) {
          return false;
        }
        return true;
      })
      .map((inv) => {
        const unit = unitsMap.get(inv.unit_id);
        const tenant = tenantsMap.get(inv.tenant_id);
        const cachedCharge = charges.get(inv.id);
        const isActive =
          cachedCharge !== undefined &&
          cachedCharge.status !== 'CANCELED' &&
          cachedCharge.status !== 'REFUNDED';
        return {
          invoice: inv,
          unitLabel: unit?.identifier ?? `Unidade ${inv.unit_id.slice(0, 6)}`,
          tenantName: tenant?.full_name ?? 'Inquilino',
          tenantPhone: tenant?.phone ?? '',
          fineAndInterestCents: inv.fine_cents + inv.interest_cents,
          activeChargeProvider: isActive ? cachedCharge.provider : null,
        };
      })
      .filter((row) => {
        if (!term) {
          return true;
        }
        return (
          row.unitLabel.toLowerCase().includes(term) || row.tenantName.toLowerCase().includes(term)
        );
      })
      .sort((a, b) => b.invoice.due_date.localeCompare(a.invoice.due_date));
  });

  protected readonly selectedTenant = computed<TenantResponse | null>(() => {
    const inv = this.selectedInvoice();
    if (!inv) {
      return null;
    }
    return this.tenantById().get(inv.tenant_id) ?? null;
  });

  protected readonly isSelectedTenantMissingEmail = computed(() => {
    const tenant = this.selectedTenant();
    return Boolean(tenant && !tenant.anonymized_at && !tenant.email?.trim());
  });

  protected readonly isSelectedOpen = computed(() => {
    const status = this.selectedInvoice()?.status;
    return status === 'PENDING' || status === 'OVERDUE';
  });

  protected readonly activeSelectedCharge = computed(() => {
    const charge = this.selectedCharge();
    if (!charge || charge.status === 'CANCELED') {
      return null;
    }
    return charge;
  });

  protected readonly pixImageSrc = computed(() =>
    buildSafePixQrDataUrl(this.activeSelectedCharge()?.pix_qr_code_image_base64),
  );

  protected readonly safeInvoiceUrl = computed(() =>
    sanitizeExternalHttpsUrl(this.activeSelectedCharge()?.invoice_url),
  );

  protected readonly safeBankSlipUrl = computed(() =>
    sanitizeExternalHttpsUrl(this.activeSelectedCharge()?.bank_slip_url),
  );

  protected readonly selectedWhatsAppUrl = computed(() => {
    const inv = this.selectedInvoice();
    if (!inv) {
      return null;
    }
    const tenant = this.tenantById().get(inv.tenant_id);
    if (!tenant?.phone) {
      return null;
    }
    const unit = this.unitById().get(inv.unit_id);
    const charge = this.activeSelectedCharge();
    const refMonthFormatted = inv.reference_month.slice(0, 7).split('-').reverse().join('/');
    const dueDateFormatted = inv.due_date.split('-').reverse().join('/');

    return buildWhatsAppChargeUrl(tenant.phone, {
      tenantName: tenant.full_name,
      unitIdentifier: unit?.identifier,
      referenceMonth: refMonthFormatted,
      amountCents: inv.total_due_cents,
      dueDate: dueDateFormatted,
      invoiceUrl: this.safeInvoiceUrl() ?? this.safeBankSlipUrl() ?? null,
      pixCopyPaste: charge?.pix_qr_code_payload ?? null,
    });
  });

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    const monthParam = query.get('month');
    if (monthParam && /^\d{4}-\d{2}/.test(monthParam)) {
      const [yearStr, monthStr] = monthParam.split('-');
      this.referenceMonthDate.set(
        new Date(Number.parseInt(yearStr, 10), Number.parseInt(monthStr, 10) - 1, 1),
      );
    }

    const focusInvoiceId = query.get('invoiceId');
    this.loadInvoices(focusInvoiceId);
    this.loadActiveGatewayIfAdmin();
  }

  protected loadInvoices(focusInvoiceId?: string | null): void {
    this.loading.set(true);
    forkJoin({
      invoices: this.invoicesService.listInvoices({
        limit: 100,
        offset: 0,
        dueWithinDays: this.dueWithinDaysFilter(),
      }),
      units: this.propertiesService
        .listAllUnits(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      tenants: this.tenantsService
        .listTenants('', 100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ invoices, units, tenants }) => {
          this.invoices.set(invoices.data);
          this.units.set(units.data);
          this.tenants.set(tenants.data);

          if (focusInvoiceId) {
            const match = invoices.data.find((inv) => inv.id === focusInvoiceId);
            if (match) {
              this.openInvoiceDrawer(match);
            }
          }
        },
      });
  }

  protected openCreateInvoiceDialog(): void {
    this.createInvoiceDialogVisible.set(true);
    if (this.leases().length === 0) {
      this.leasesService
        .listLeases('ACTIVE', 100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 })))
        .subscribe((res) => this.leases.set(res.data));
    }
  }

  protected openInvoiceDrawer(invoice: InvoiceResponse): void {
    this.selectedInvoice.set(invoice);
    this.drawerVisible.set(true);
    this.chargeError.set(null);
    this.addItemError.set(null);
    this.addItemForm.reset({ item_type: 'WATER', description: '', amount_brl: '' });

    this.refreshInvoiceDetail(invoice.id);
  }

  protected onDrawerVisibleChange(visible: boolean): void {
    this.drawerVisible.set(visible);
    if (!visible) {
      this.cancelDrawerRequests();
    }
  }

  protected formatAddItemAmount(): void {
    const cents = Math.max(0, parseBrlInputToCents(this.addItemForm.controls.amount_brl.value));
    this.addItemForm.controls.amount_brl.setValue(formatCentsToBrl(cents));
  }

  protected submitAddItem(): void {
    const inv = this.selectedInvoice();
    if (!inv || this.addItemForm.invalid) {
      this.addItemForm.markAllAsTouched();
      return;
    }

    const raw = this.addItemForm.getRawValue();
    const absCents = Math.abs(parseBrlInputToCents(raw.amount_brl));
    if (absCents <= 0) {
      this.addItemError.set('Informe um valor maior que zero.');
      return;
    }

    const signedCents = raw.item_type === 'DISCOUNT' ? -absCents : absCents;
    this.addingItem.set(true);
    this.addItemError.set(null);

    this.invoicesService
      .addInvoiceItem(inv.id, {
        item_type: raw.item_type,
        description: raw.description.trim(),
        amount_cents: signedCents,
      })
      .pipe(finalize(() => this.addingItem.set(false)))
      .subscribe({
        next: (updated) => {
          this.applyUpdatedInvoice(updated);
          this.addItemForm.reset({ item_type: 'WATER', description: '', amount_brl: '' });
          this.messageService.add({
            severity: 'success',
            summary: 'Lançamento adicionado',
            detail: 'O valor total da fatura foi recalculado.',
          });
          if (this.activeSelectedCharge()) {
            this.loadCharge(updated.id);
          }
        },
        error: (err: unknown) => {
          this.addItemError.set(parseProblemDetail(err).detail);
        },
      });
  }

  protected issueCharge(): void {
    const inv = this.selectedInvoice();
    if (!inv || this.issuingCharge()) {
      return;
    }

    this.issuingCharge.set(true);
    this.chargeError.set(null);

    this.invoicesService
      .createInvoiceCharge(inv.id, { billing_type: this.billingType() })
      .pipe(finalize(() => this.issuingCharge.set(false)))
      .subscribe({
        next: ({ charge, created }) => {
          this.setChargeState(inv.id, charge);
          const providerName = paymentProviderLabel(charge.provider);
          this.messageService.add({
            severity: created ? 'success' : 'info',
            summary: created ? `Cobrança ${providerName} emitida` : 'Cobrança ativa encontrada',
            detail: created
              ? 'Disponível no Portal do Inquilino e enviada automaticamente via WhatsApp (se habilitado).'
              : 'Esta fatura já possui uma cobrança ativa disponível.',
          });
        },
        error: (err: unknown) => {
          const mapped = mapPaymentError(err, 'staff-charge');
          this.chargeError.set(mapped);
          this.messageService.add({
            severity: mapped.status === 429 ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  protected syncCharge(): void {
    const inv = this.selectedInvoice();
    if (!inv || this.syncingCharge()) {
      return;
    }

    this.syncingCharge.set(true);
    this.chargeError.set(null);

    this.invoicesService
      .syncInvoiceCharge(inv.id)
      .pipe(finalize(() => this.syncingCharge.set(false)))
      .subscribe({
        next: (charge) => {
          this.setChargeState(inv.id, charge);
          this.refreshInvoiceDetail(inv.id);
          const providerName = paymentProviderLabel(charge.provider);
          this.messageService.add({
            severity: 'info',
            summary: 'Status sincronizado',
            detail: `Status da cobrança atualizado junto ao ${providerName}.`,
          });
        },
        error: (err: unknown) => {
          const mapped = mapPaymentError(err, 'staff-charge');
          this.chargeError.set(mapped);
          this.messageService.add({
            severity: mapped.status === 429 ? 'warn' : 'error',
            summary: mapped.title,
            detail: mapped.detail,
          });
        },
      });
  }

  protected confirmCancelCharge(): void {
    const inv = this.selectedInvoice();
    const active = this.activeSelectedCharge();
    if (!inv || !active || this.cancelingCharge()) {
      return;
    }

    const providerName = paymentProviderLabel(active.provider);
    this.confirmationService.confirm({
      header: `Cancelar cobrança (${providerName})`,
      message: `Deseja cancelar a cobrança ativa no ${providerName}? A fatura permanecerá em aberto no sistema.`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Cancelar cobrança',
      rejectLabel: 'Manter',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.cancelingCharge.set(true);
        this.invoicesService
          .cancelInvoiceCharge(inv.id)
          .pipe(finalize(() => this.cancelingCharge.set(false)))
          .subscribe({
            next: () => {
              this.selectedCharge.set(null);
              this.chargeCache.update((map) => {
                const next = new Map(map);
                next.delete(inv.id);
                return next;
              });
              this.messageService.add({
                severity: 'success',
                summary: 'Cobrança cancelada',
                detail: `A cobrança no ${providerName} foi cancelada.`,
              });
            },
            error: (err: unknown) => {
              const mapped = mapPaymentError(err, 'staff-charge');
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

  protected copyText(value: string | null | undefined, label: string): void {
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(value).then(() => {
      this.messageService.add({
        severity: 'success',
        summary: 'Copiado',
        detail: `${label} copiado para a área de transferência.`,
        life: 3000,
      });
    });
  }

  protected openSettleDialog(): void {
    this.settleDialogVisible.set(true);
  }

  protected onInvoiceSettled(updated: InvoiceResponse): void {
    this.applyUpdatedInvoice(updated);
    this.refreshInvoiceDetail(updated.id);
  }

  protected downloadReceipt(invoice: InvoiceResponse): void {
    this.downloadingReceipt.set(true);
    this.invoicesService
      .downloadReceiptPdf(invoice.id)
      .pipe(finalize(() => this.downloadingReceipt.set(false)))
      .subscribe({
        next: (blob) => {
          triggerBlobDownload(blob, `recibo-${invoice.reference_month.slice(0, 7)}.pdf`);
        },
      });
  }

  private loadActiveGatewayIfAdmin(): void {
    if (!this.authStore.hasRole('ADMIN')) {
      return;
    }

    this.settingsService
      .getPaymentGatewayConfig()
      .pipe(catchError(() => of(null)))
      .subscribe((cfg) => {
        this.activeGateway.set(cfg);
        if (!cfg) {
          return;
        }
        if (cfg.provider === 'MERCADO_PAGO') {
          this.billingType.set(cfg.default_billing_type === 'BOLETO' ? 'BOLETO' : 'PIX');
        } else {
          this.billingType.set(cfg.default_billing_type);
        }
      });
  }

  private cancelDrawerRequests(): void {
    this.detailSub?.unsubscribe();
    this.detailSub = null;
    this.chargeSub?.unsubscribe();
    this.chargeSub = null;
  }

  private refreshInvoiceDetail(invoiceId: string): void {
    this.detailSub?.unsubscribe();
    this.loadingDetail.set(true);
    this.detailSub = this.invoicesService
      .getInvoice(invoiceId)
      .pipe(finalize(() => this.loadingDetail.set(false)))
      .subscribe({
        next: (fullInvoice) => this.applyUpdatedInvoice(fullInvoice),
      });

    this.loadCharge(invoiceId);
  }

  private loadCharge(invoiceId: string): void {
    this.chargeSub?.unsubscribe();
    this.loadingCharge.set(true);
    this.chargeSub = this.invoicesService
      .getInvoiceCharge(invoiceId)
      .pipe(
        catchError(() => of(null)),
        finalize(() => this.loadingCharge.set(false)),
      )
      .subscribe((charge) => {
        if (charge) {
          this.setChargeState(invoiceId, charge);
        } else {
          this.selectedCharge.set(null);
        }
      });
  }

  private setChargeState(invoiceId: string, charge: InvoiceChargeResponse): void {
    this.selectedCharge.set(charge);
    this.chargeCache.update((current) => {
      const next = new Map(current);
      next.set(invoiceId, charge);
      return next;
    });
  }

  private applyUpdatedInvoice(updated: InvoiceResponse): void {
    this.selectedInvoice.set(updated);
    this.invoices.update((list) => list.map((inv) => (inv.id === updated.id ? updated : inv)));
  }
}
