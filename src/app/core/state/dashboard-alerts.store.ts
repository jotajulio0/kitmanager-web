import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, finalize, of, tap } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';
import {
  DashboardAlerts,
  DashboardSummaryResponse,
  InvoiceAlert,
  LeaseAlert,
} from '../api/api-types';
import { ShellAlertsStore } from './shell-alerts.store';

@Injectable({ providedIn: 'root' })
export class DashboardAlertsStore {
  private readonly api = inject(ApiClientService);
  private readonly shellAlerts = inject(ShellAlertsStore);

  private readonly _expiringLeases = signal<readonly LeaseAlert[]>([]);
  private readonly _readjustmentDueLeases = signal<readonly LeaseAlert[]>([]);
  private readonly _upcomingDueInvoices = signal<readonly InvoiceAlert[]>([]);
  private readonly _loading = signal<boolean>(false);
  private readonly _loaded = signal<boolean>(false);

  readonly expiringLeases = this._expiringLeases.asReadonly();
  readonly readjustmentDueLeases = this._readjustmentDueLeases.asReadonly();
  readonly upcomingDueInvoices = this._upcomingDueInvoices.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly loaded = this._loaded.asReadonly();

  readonly totalCount = computed(
    () =>
      this._expiringLeases().length +
      this._readjustmentDueLeases().length +
      this._upcomingDueInvoices().length
  );

  readonly hasAlerts = computed(() => this.totalCount() > 0);

  setAlerts(alerts: DashboardAlerts): void {
    const expiring = alerts.expiring_leases ?? [];
    const readjustments = alerts.readjustment_due_leases ?? [];
    const upcomingInvoices = alerts.upcoming_due_invoices ?? [];

    this._expiringLeases.set(expiring);
    this._readjustmentDueLeases.set(readjustments);
    this._upcomingDueInvoices.set(upcomingInvoices);
    this._loaded.set(true);

    this.shellAlerts.setUnreadCount(
      expiring.length + readjustments.length + upcomingInvoices.length
    );
  }

  refresh(): void {
    if (this._loading()) {
      return;
    }

    this._loading.set(true);
    this.api
      .get<DashboardSummaryResponse>('/dashboard/summary')
      .pipe(
        tap((summary) => this.setAlerts(summary.alerts)),
        catchError(() => of(null)),
        finalize(() => this._loading.set(false))
      )
      .subscribe();
  }

  clear(): void {
    this._expiringLeases.set([]);
    this._readjustmentDueLeases.set([]);
    this._upcomingDueInvoices.set([]);
    this._loaded.set(false);
    this.shellAlerts.setUnreadCount(0);
  }
}
