import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import {
  LeaseResponse,
  LeaseStatus,
  PropertyResponse,
  TenantResponse,
  UnitResponse,
} from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { sanitizeFilenameSegment, triggerBlobDownload } from '../../core/utils/download.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../shared/directives/has-role.directive';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { PropertiesService } from '../properties/properties.service';
import { TenantsService } from '../tenants/tenants.service';
import { CreateLeaseDialogComponent } from './create-lease-dialog.component';
import { LeaseReadjustmentDrawerComponent } from './lease-readjustment-drawer.component';
import { LeasesService, guaranteeTypeLabel, readjustmentIndexLabel } from './leases.service';
import { TerminateLeaseDialogComponent } from './terminate-lease-dialog.component';

type LeaseFilter = 'ALL' | LeaseStatus;

interface LeaseRowView {
  lease: LeaseResponse;
  unitLabel: string;
  propertyName: string;
  tenantName: string;
  totalMonthlyCents: number;
}

@Component({
  selector: 'km-leases-page',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    SelectButtonModule,
    SkeletonModule,
    TableModule,
    HasRoleDirective,
    CentsToBrlPipe,
    KmPageHeaderComponent,
    KmEmptyStateComponent,
    KmStatusPillComponent,
    CreateLeaseDialogComponent,
    LeaseReadjustmentDrawerComponent,
    TerminateLeaseDialogComponent,
  ],
  templateUrl: './leases-page.component.html',
  styleUrl: './leases-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeasesPageComponent implements OnInit {
  private readonly leasesService = inject(LeasesService);
  private readonly propertiesService = inject(PropertiesService);
  private readonly tenantsService = inject(TenantsService);
  private readonly authStore = inject(AuthStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly loading = signal(true);
  protected readonly leases = signal<readonly LeaseResponse[]>([]);
  protected readonly properties = signal<readonly PropertyResponse[]>([]);
  protected readonly units = signal<readonly UnitResponse[]>([]);
  protected readonly tenants = signal<readonly TenantResponse[]>([]);
  protected readonly statusFilter = signal<LeaseFilter>('ALL');
  protected readonly highlightedLeaseId = signal<string | null>(null);
  protected readonly downloadingPdfId = signal<string | null>(null);

  protected readonly createDialogVisible = signal(false);
  protected readonly terminateDialogVisible = signal(false);
  protected readonly terminatingLease = signal<LeaseResponse | null>(null);
  protected readonly readjustmentDrawerVisible = signal(false);
  protected readonly readjustingLeaseId = signal<string | null>(null);

  protected readonly guaranteeTypeLabel = guaranteeTypeLabel;
  protected readonly readjustmentIndexLabel = readjustmentIndexLabel;
  protected readonly canApplyReadjustment = computed(() =>
    this.authStore.hasRole(['ADMIN', 'MANAGER']),
  );

  protected readonly statusOptions = [
    { label: 'Todos', value: 'ALL' as LeaseFilter },
    { label: 'Ativos', value: 'ACTIVE' as LeaseFilter },
    { label: 'Encerrados', value: 'ENDED' as LeaseFilter },
    { label: 'Cancelados', value: 'CANCELED' as LeaseFilter },
  ];

  protected readonly rows = computed<LeaseRowView[]>(() => {
    const filter = this.statusFilter();
    const propById = new Map(this.properties().map((p) => [p.id, p]));
    const unitById = new Map(this.units().map((u) => [u.id, u]));
    const tenantById = new Map(this.tenants().map((t) => [t.id, t]));

    return this.leases()
      .filter((lease) => filter === 'ALL' || lease.status === filter)
      .map((lease) => {
        const unit = unitById.get(lease.unit_id);
        const prop = unit ? propById.get(unit.property_id) : undefined;
        const tenant = tenantById.get(lease.tenant_id);
        return {
          lease,
          unitLabel: unit?.identifier ?? `Unidade ${lease.unit_id.slice(0, 6)}`,
          propertyName: prop?.name ?? 'Imóvel',
          tenantName: tenant?.full_name ?? 'Inquilino',
          totalMonthlyCents: lease.rent_amount_cents + lease.condo_fee_cents,
        };
      });
  });

  protected readonly selectedReadjustmentRow = computed<LeaseRowView | null>(() => {
    const id = this.readjustingLeaseId();
    if (!id) {
      return null;
    }
    const propById = new Map(this.properties().map((p) => [p.id, p]));
    const unitById = new Map(this.units().map((u) => [u.id, u]));
    const tenantById = new Map(this.tenants().map((t) => [t.id, t]));
    const lease = this.leases().find((item) => item.id === id);
    if (!lease) {
      return null;
    }
    const unit = unitById.get(lease.unit_id);
    const prop = unit ? propById.get(unit.property_id) : undefined;
    const tenant = tenantById.get(lease.tenant_id);
    return {
      lease,
      unitLabel: unit?.identifier ?? `Unidade ${lease.unit_id.slice(0, 6)}`,
      propertyName: prop?.name ?? 'Imóvel',
      tenantName: tenant?.full_name ?? 'Inquilino',
      totalMonthlyCents: lease.rent_amount_cents + lease.condo_fee_cents,
    };
  });

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    const leaseId = query.get('leaseId');
    this.highlightedLeaseId.set(leaseId);
    const shouldOpenCreate =
      query.get('action') === 'new' && this.authStore.hasRole(['ADMIN', 'MANAGER']);
    const shouldOpenReadjust = query.get('action') === 'readjust' && Boolean(leaseId);

    this.loadAll(shouldOpenCreate, shouldOpenReadjust ? leaseId : null);
  }

  protected loadAll(openCreateAfter = false, openReadjustLeaseId: string | null = null): void {
    this.loading.set(true);
    forkJoin({
      leases: this.leasesService.listLeases(null, 100, 0),
      properties: this.propertiesService
        .listProperties(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      units: this.propertiesService
        .listAllUnits(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      tenants: this.tenantsService
        .listTenants('', 100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ leases, properties, units, tenants }) => {
          this.leases.set(leases.data);
          this.properties.set(properties.data);
          this.units.set(units.data);
          this.tenants.set(tenants.data);

          if (openCreateAfter) {
            this.createDialogVisible.set(true);
          } else if (
            openReadjustLeaseId &&
            leases.data.some((item) => item.id === openReadjustLeaseId)
          ) {
            this.readjustingLeaseId.set(openReadjustLeaseId);
            this.readjustmentDrawerVisible.set(true);
          }
        },
      });
  }

  protected openCreateDialog(): void {
    this.createDialogVisible.set(true);
  }

  protected openReadjustmentDrawer(row: LeaseRowView): void {
    this.readjustingLeaseId.set(row.lease.id);
    this.readjustmentDrawerVisible.set(true);
  }

  protected onReadjustmentDrawerVisibleChange(visible: boolean): void {
    this.readjustmentDrawerVisible.set(visible);
    if (!visible) {
      this.readjustingLeaseId.set(null);
    }
  }

  protected openTerminateDialog(lease: LeaseResponse): void {
    this.terminatingLease.set(lease);
    this.terminateDialogVisible.set(true);
  }

  protected downloadContract(row: LeaseRowView): void {
    this.downloadingPdfId.set(row.lease.id);
    this.leasesService
      .downloadContractPdf(row.lease.id)
      .pipe(finalize(() => this.downloadingPdfId.set(null)))
      .subscribe({
        next: (blob) => {
          const slug = sanitizeFilenameSegment(row.unitLabel) || row.lease.id.slice(0, 8);
          triggerBlobDownload(blob, `contrato-${slug}.pdf`);
        },
      });
  }
}
