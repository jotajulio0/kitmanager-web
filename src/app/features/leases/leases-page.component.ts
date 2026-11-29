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
import { LeasesService, guaranteeTypeLabel } from './leases.service';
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

  protected readonly guaranteeTypeLabel = guaranteeTypeLabel;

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
          propertyName: prop?.name ?? 'Empreendimento',
          tenantName: tenant?.full_name ?? 'Inquilino',
          totalMonthlyCents: lease.rent_amount_cents + lease.condo_fee_cents,
        };
      });
  });

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    this.highlightedLeaseId.set(query.get('leaseId'));
    const shouldOpenCreate = query.get('action') === 'new' && this.authStore.hasRole(['ADMIN', 'MANAGER']);

    this.loadAll(shouldOpenCreate);
  }

  protected loadAll(openCreateAfter = false): void {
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
          }
        },
      });
  }

  protected openCreateDialog(): void {
    this.createDialogVisible.set(true);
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
