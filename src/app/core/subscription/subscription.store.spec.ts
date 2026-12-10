import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SubscriptionStatusResponse } from '../api/api-types';
import { SubscriptionService } from './subscription.service';
import { SubscriptionStore } from './subscription.store';

function makeStatus(paid: boolean): SubscriptionStatusResponse {
  return {
    id: '0195f1b2-0000-7000-8000-000000000001',
    organization_id: '0195f1b2-0000-7000-8000-000000000002',
    plan_code: paid ? 'STARTER' : 'TRIAL',
    billing_cycle: 'MONTHLY',
    status: paid ? 'ACTIVE' : 'TRIALING',
    is_paid_active: paid,
    price_cents: paid ? 3990 : 0,
    trial_days_remaining: paid ? 0 : 14,
    trial_expired: false,
    checkout_enabled: true,
    usage: {
      properties_used: 1,
      max_properties: paid ? null : 1,
      units_used: 1,
      max_units: paid ? 10 : 1,
      whatsapp_used_month: 0,
      monthly_whatsapp_quota: paid ? 100 : 0,
    },
    features: {
      leases: paid,
      signatures: paid,
      billing: paid,
      whatsapp: paid,
      team_invite: paid,
      imports: paid,
      agreements: paid,
      projections: paid,
    },
    plans: [],
  };
}

describe('SubscriptionStore', () => {
  it('locks paid features during free trial and unlocks after subscription activation', () => {
    const mockService = {
      getStatus: () => of(makeStatus(false)),
    };

    TestBed.configureTestingModule({
      providers: [SubscriptionStore, { provide: SubscriptionService, useValue: mockService }],
    });

    const store = TestBed.inject(SubscriptionStore);
    store.ensureLoaded();

    expect(store.loaded()).toBe(true);
    expect(store.isTrial()).toBe(true);
    expect(store.isPaidActive()).toBe(false);
    expect(store.isFeatureLocked('leases')).toBe(true);
    expect(store.isFeatureLocked('billing')).toBe(true);
    expect(store.isFeatureLocked('whatsapp')).toBe(true);
    expect(store.isFeatureLocked('team_invite')).toBe(true);

    store.applyUpdatedStatus(makeStatus(true));

    expect(store.isPaidActive()).toBe(true);
    expect(store.isFeatureLocked('leases')).toBe(false);
    expect(store.isFeatureLocked('billing')).toBe(false);
    expect(store.isFeatureLocked('whatsapp')).toBe(false);
    expect(store.isFeatureLocked('team_invite')).toBe(false);
  });
});
