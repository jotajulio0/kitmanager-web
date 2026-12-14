import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, of, tap } from 'rxjs';
import { PaidFeatureKey, SubscriptionStatusResponse } from '../api/api-types';
import { SubscriptionService } from './subscription.service';

@Injectable({ providedIn: 'root' })
export class SubscriptionStore {
  private readonly service = inject(SubscriptionService);

  private readonly state = signal<SubscriptionStatusResponse | null>(null);
  private readonly loadingState = signal(false);
  private readonly loadedState = signal(false);
  private readonly paywallTriggeredState = signal(false);

  readonly status = this.state.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly loaded = this.loadedState.asReadonly();

  readonly isPaidActive = computed(() => this.state()?.is_paid_active ?? false);
  readonly planCode = computed(() => this.state()?.plan_code ?? 'TRIAL');
  readonly subscriptionStatus = computed(() => this.state()?.status ?? 'TRIALING');
  readonly trialDaysRemaining = computed(() => this.state()?.trial_days_remaining ?? 0);
  readonly trialExpired = computed(() => this.state()?.trial_expired ?? false);
  readonly isTrial = computed(() => this.planCode() === 'TRIAL' && !this.isPaidActive());
  readonly plans = computed(() => this.state()?.plans ?? []);
  readonly usage = computed(() => this.state()?.usage ?? null);
  readonly features = computed(() => this.state()?.features ?? null);

  ensureLoaded(): void {
    if (this.loadedState() || this.loadingState()) {
      return;
    }
    this.refresh(true).subscribe();
  }

  refresh(silent = false): Observable<SubscriptionStatusResponse | null> {
    this.loadingState.set(true);
    return this.service.getStatus(silent).pipe(
      tap((res) => {
        this.state.set(res);
        this.loadedState.set(true);
        if (res.is_paid_active) {
          this.paywallTriggeredState.set(false);
        }
      }),
      catchError(() => {
        return of(null);
      }),
      finalize(() => this.loadingState.set(false)),
    );
  }

  applyUpdatedStatus(next: SubscriptionStatusResponse): void {
    this.state.set(next);
    this.loadedState.set(true);
    this.paywallTriggeredState.set(!next.is_paid_active);
  }

  markPaywalled(): void {
    this.paywallTriggeredState.set(true);
  }

  isFeatureLocked(feature: PaidFeatureKey): boolean {
    const current = this.state();
    if (!current) {
      return this.paywallTriggeredState();
    }
    return !current.features[feature];
  }

  clear(): void {
    this.state.set(null);
    this.loadedState.set(false);
    this.loadingState.set(false);
    this.paywallTriggeredState.set(false);
  }
}
