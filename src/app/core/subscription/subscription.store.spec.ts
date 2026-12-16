import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SubscriptionStatusResponse } from '../api/api-types';
import { SubscriptionService } from './subscription.service';
import { SubscriptionStore } from './subscription.store';

function makeStatus(paid: boolean, trialExpired = false): SubscriptionStatusResponse {
  const trialActive = !paid && !trialExpired;
  const leasesAndBilling = paid || trialActive;
  return {
    id: '0195f1b2-0000-7000-8000-000000000001',
    organization_id: '0195f1b2-0000-7000-8000-000000000002',
    plan_code: paid ? 'STARTER' : 'TRIAL',
    billing_cycle: 'MONTHLY',
    status: paid ? 'ACTIVE' : 'TRIALING',
    is_paid_active: paid,
    price_cents: paid ? 3990 : 0,
    trial_days_remaining: paid || trialExpired ? 0 : 14,
    trial_expired: trialExpired,
    checkout_enabled: true,
    usage: {
      properties_used: 1,
      max_properties: paid ? 2 : 1,
      units_used: 1,
      max_units: paid ? 5 : 1,
      whatsapp_used_month: 0,
      monthly_whatsapp_quota: paid ? 50 : 0,
      signatures_used_month: 0,
      monthly_signature_quota: paid ? 5 : 0,
    },
    features: {
      leases: leasesAndBilling,
      signatures: paid,
      billing: leasesAndBilling,
      whatsapp: paid,
      team_invite: paid,
      imports: paid,
      agreements: leasesAndBilling,
      projections: paid,
    },
    plans: [],
  };
}

describe('SubscriptionStore', () => {
  it('unlocks leases and billing during active 14-day trial, keeps WhatsApp/team locked, and locks all when expired', () => {
    const mockService = {
      getStatus: () => of(makeStatus(false, false)),
    };

    TestBed.configureTestingModule({
      providers: [SubscriptionStore, { provide: SubscriptionService, useValue: mockService }],
    });

    const store = TestBed.inject(SubscriptionStore);
    store.ensureLoaded();

    expect(store.loaded()).toBe(true);
    expect(store.isTrial()).toBe(true);
    expect(store.isPaidActive()).toBe(false);
    expect(store.isFeatureLocked('leases')).toBe(false);
    expect(store.isFeatureLocked('billing')).toBe(false);
    expect(store.isFeatureLocked('whatsapp')).toBe(true);
    expect(store.isFeatureLocked('team_invite')).toBe(true);
    expect(store.isFeatureLocked('signatures')).toBe(true);

    // When 14-day trial expires, leases and billing also lock.
    store.applyUpdatedStatus(makeStatus(false, true));
    expect(store.trialExpired()).toBe(true);
    expect(store.isFeatureLocked('leases')).toBe(true);
    expect(store.isFeatureLocked('billing')).toBe(true);

    // Paid subscription unlocks everything.
    store.applyUpdatedStatus(makeStatus(true, false));
    expect(store.isPaidActive()).toBe(true);
    expect(store.isFeatureLocked('leases')).toBe(false);
    expect(store.isFeatureLocked('billing')).toBe(false);
    expect(store.isFeatureLocked('whatsapp')).toBe(false);
    expect(store.isFeatureLocked('team_invite')).toBe(false);
    expect(store.isFeatureLocked('signatures')).toBe(false);
  });
});
