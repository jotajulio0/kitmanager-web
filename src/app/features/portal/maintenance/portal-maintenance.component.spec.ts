import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { PortalLeaseResponse, PortalTicketResponse } from '../../../core/api/api-types';
import { PortalMaintenanceComponent } from './portal-maintenance.component';

registerLocaleData(localePt, 'pt-BR');

const ENDED_LEASE: PortalLeaseResponse = {
  id: 'lease-ended',
  unit_id: 'unit-1',
  unit_identifier: 'Casa B',
  area_sqm: 42,
  is_furnished: false,
  property_id: 'prop-1',
  property_name: 'Residencial Flores',
  property_street: 'Rua Central',
  property_number: '120',
  property_neighborhood: 'Centro',
  property_city: 'São Paulo',
  property_state: 'SP',
  property_zip_code: '01310-100',
  start_date: '2025-01-01',
  end_date: '2025-12-31',
  due_day: 5,
  rent_amount_cents: 120000,
  condo_fee_cents: 10000,
  total_monthly_cents: 130000,
  readjustment_index: 'IPCA',
  guarantee_type: 'DEPOSIT',
  deposit_amount_cents: 120000,
  status: 'ENDED',
  created_at: '2025-01-01T10:00:00Z',
};

const ACTIVE_LEASE: PortalLeaseResponse = {
  ...ENDED_LEASE,
  id: 'lease-active',
  unit_identifier: 'Apto 204',
  status: 'ACTIVE',
};

const SAMPLE_TICKET: PortalTicketResponse = {
  id: 'tk-1',
  property_id: 'prop-1',
  property_name: 'Residencial Flores',
  unit_id: 'unit-1',
  unit_identifier: 'Apto 204',
  title: 'Vazamento na pia',
  description: 'Sifão pingando sob a pia da cozinha.',
  priority: 'HIGH',
  status: 'IN_PROGRESS',
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

describe('PortalMaintenanceComponent', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalMaintenanceComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('disables ticket creation and displays a clear warning when no active lease exists', () => {
    const fixture = TestBed.createComponent(PortalMaintenanceComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/portal/tickets')
      .flush({ data: [], limit: 50, offset: 0 });
    httpTesting.expectOne('/api/v1/portal/leases').flush({ data: [ENDED_LEASE] });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent ?? '').toContain('Apenas contratos ativos podem abrir novos chamados');

    const buttons = Array.from(el.querySelectorAll('button'));
    const createBtn = buttons.find((b) => (b.textContent ?? '').includes('Abrir Chamado'));
    expect(createBtn?.disabled).toBe(true);

    // Calling submitCreateTicket directly must remain blocked and emit zero HTTP calls
    const cmp = fixture.componentInstance as unknown as {
      hasActiveLease: () => boolean;
      submitCreateTicket: () => void;
    };
    expect(cmp.hasActiveLease()).toBe(false);
    cmp.submitCreateTicket();
    expect(httpTesting.match('/api/v1/portal/tickets').length).toBe(0);
  });

  it('pre-selects the active lease, creates a ticket, and renders timeline without landlord cost fields', () => {
    const fixture = TestBed.createComponent(PortalMaintenanceComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/portal/tickets')
      .flush({ data: [], limit: 50, offset: 0 });
    httpTesting.expectOne('/api/v1/portal/leases').flush({ data: [ACTIVE_LEASE, ENDED_LEASE] });
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      openCreateDialog: () => void;
      submitCreateTicket: () => void;
      createForm: {
        controls: {
          leaseId: { value: string };
          title: { setValue: (v: string) => void };
          description: { setValue: (v: string) => void };
          priority: { setValue: (v: string) => void };
        };
      };
    };

    cmp.openCreateDialog();
    expect(cmp.createForm.controls.leaseId.value).toBe('lease-active');

    cmp.createForm.controls.title.setValue('Vazamento na pia');
    cmp.createForm.controls.description.setValue('Sifão pingando sob a pia da cozinha.');
    cmp.createForm.controls.priority.setValue('HIGH');
    cmp.submitCreateTicket();

    const postReq = httpTesting.expectOne('/api/v1/portal/tickets');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      lease_id: 'lease-active',
      title: 'Vazamento na pia',
      description: 'Sifão pingando sob a pia da cozinha.',
      priority: 'HIGH',
    });
    postReq.flush(SAMPLE_TICKET, { status: 201, statusText: 'Created' });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Vazamento na pia');
    expect(text).toContain('Em andamento');
    expect(text).not.toContain('Custo');
    expect(text).not.toContain('cost_cents');
  });
});
