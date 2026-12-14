import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MessageService } from 'primeng/api';
import { InvoiceResponse } from '../../../core/api/api-types';
import { ManualSettlementDialogComponent } from './manual-settlement-dialog.component';

const SAMPLE_INVOICE: InvoiceResponse = {
  id: 'inv-100',
  organization_id: 'org-1',
  lease_id: 'lease-1',
  unit_id: 'unit-1',
  tenant_id: 'tenant-1',
  reference_month: '2026-11-01',
  due_date: '2026-11-10',
  total_amount_cents: 120000,
  fine_cents: 2400,
  interest_cents: 600,
  total_due_cents: 123000,
  paid_amount_cents: 0,
  status: 'OVERDUE',
  charge_kind: 'MONTHLY',
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-12T00:00:00Z',
};

@Component({
  imports: [ManualSettlementDialogComponent],
  template: `
    <km-manual-settlement-dialog
      [visible]="visible()"
      [invoice]="invoice()"
      (visibleChange)="visible.set($event)"
      (settled)="settledInvoice.set($event)"
    />
  `,
})
class TestHostComponent {
  readonly visible = signal(false);
  readonly invoice = signal<InvoiceResponse | null>(SAMPLE_INVOICE);
  readonly settledInvoice = signal<InvoiceResponse | null>(null);
}

describe('ManualSettlementDialogComponent idempotency key persistence', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), MessageService],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('persists the exact same Idempotency-Key across retries after a failed settlement attempt', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;

    // Open modal
    host.visible.set(true);
    fixture.detectChanges();

    const dialogDebug = fixture.debugElement.query(By.directive(ManualSettlementDialogComponent));
    const dialogCmp = dialogDebug.componentInstance as ManualSettlementDialogComponent;

    const initialKey = dialogCmp.idempotencyKey();
    expect(initialKey.length).toBeGreaterThan(10);

    // First attempt -> simulate transient network / 503 failure
    (dialogCmp as unknown as { onSubmit(): void }).onSubmit();
    const firstReq = httpTesting.expectOne('/api/v1/invoices/inv-100/pay');
    expect(firstReq.request.method).toBe('POST');
    expect(firstReq.request.headers.get('Idempotency-Key')).toBe(initialKey);
    expect(firstReq.request.body.paid_amount_cents).toBe(123000);
    firstReq.flush(
      { title: 'Service Unavailable', status: 503, detail: 'Temporary timeout' },
      { status: 503, statusText: 'Service Unavailable' }
    );
    fixture.detectChanges();

    // Key must NOT rotate on retry
    expect(dialogCmp.idempotencyKey()).toBe(initialKey);

    // Second attempt (retry) -> succeeds with the EXACT same Idempotency-Key
    (dialogCmp as unknown as { onSubmit(): void }).onSubmit();
    const retryReq = httpTesting.expectOne('/api/v1/invoices/inv-100/pay');
    expect(retryReq.request.headers.get('Idempotency-Key')).toBe(initialKey);
    retryReq.flush({
      ...SAMPLE_INVOICE,
      status: 'PAID',
      paid_amount_cents: 123000,
      payment_method: 'PIX',
      paid_at: '2026-11-29T19:00:00Z',
    });
    fixture.detectChanges();

    expect(host.settledInvoice()?.status).toBe('PAID');
    expect(host.visible()).toBe(false);

    // Reopening the modal for a new settlement must generate a fresh key
    host.visible.set(true);
    fixture.detectChanges();
    expect(dialogCmp.idempotencyKey()).not.toBe(initialKey);
  });
});
