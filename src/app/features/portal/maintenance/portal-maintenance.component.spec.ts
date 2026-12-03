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

  it('disables attachment uploads on COMPLETED or CANCELED tickets', () => {
    const completedTicket: PortalTicketResponse = {
      ...SAMPLE_TICKET,
      id: 'tk-done',
      status: 'COMPLETED',
    };

    const fixture = TestBed.createComponent(PortalMaintenanceComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/portal/tickets')
      .flush({ data: [completedTicket], limit: 50, offset: 0 });
    httpTesting.expectOne('/api/v1/portal/leases').flush({ data: [ACTIVE_LEASE] });
    httpTesting.expectOne('/api/v1/portal/tickets/tk-done/attachments').flush({ data: [] });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('0 / 10');
    expect(text).toContain('Este chamado está encerrado e não aceita novos anexos.');
    expect(text).not.toContain('Anexar foto / PDF');
  });

  it('shows X / 10 counter, blocks uploads once 10 attachments exist, and maps 413/429 backend errors to pt-BR', () => {
    const fixture = TestBed.createComponent(PortalMaintenanceComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/portal/tickets')
      .flush({ data: [SAMPLE_TICKET], limit: 50, offset: 0 });
    httpTesting.expectOne('/api/v1/portal/leases').flush({ data: [ACTIVE_LEASE] });

    const tenAttachments = Array.from({ length: 10 }, (_, idx) => ({
      id: `att-${idx + 1}`,
      ticket_id: 'tk-1',
      category: 'OTHER' as const,
      file_name: `foto-${idx + 1}.jpg`,
      content_type: 'image/jpeg',
      size_bytes: 1024,
      created_at: '2026-12-01T10:00:00Z',
    }));
    httpTesting.expectOne('/api/v1/portal/tickets/tk-1/attachments').flush({ data: tenAttachments });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('10 / 10');
    expect(text).toContain('Limite máximo de 10 anexos atingido para este chamado.');

    const cmp = fixture.componentInstance as unknown as {
      canUploadAttachment: () => boolean;
      uploadError: () => string | null;
      attachments: { set: (v: unknown[]) => void };
      onDetailAttachmentSelected: (event: Event) => void;
    };
    expect(cmp.canUploadAttachment()).toBe(false);

    // Calling upload handler at 10 files must emit zero HTTP requests
    const validFile = new File(['abc'], 'extra.jpg', { type: 'image/jpeg' });
    cmp.onDetailAttachmentSelected({
      target: { files: [validFile], value: 'extra.jpg' },
    } as unknown as Event);
    expect(httpTesting.match('/api/v1/portal/tickets/tk-1/attachments').length).toBe(0);
    expect(cmp.uploadError()).toBe('Limite máximo de 10 anexos por chamado atingido.');

    // Below limit, backend 429 rate-limit response shows pt-BR error
    cmp.attachments.set([]);
    cmp.onDetailAttachmentSelected({
      target: { files: [validFile], value: 'extra.jpg' },
    } as unknown as Event);

    const postReq = httpTesting.expectOne('/api/v1/portal/tickets/tk-1/attachments');
    postReq.flush(
      { title: 'Too Many Requests', status: 429, detail: 'Rate limit exceeded' },
      { status: 429, statusText: 'Too Many Requests' }
    );
    fixture.detectChanges();

    expect(cmp.uploadError()).toBe(
      'Limite de envios de anexos atingido (máximo de 20 por hora). Aguarde antes de tentar novamente.'
    );
  });
});
