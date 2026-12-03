import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { TicketAttachmentResponse, TicketResponse, UserRole } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { MaintenancePageComponent } from './maintenance-page.component';

registerLocaleData(localePt, 'pt-BR');

const PORTAL_TICKET: TicketResponse = {
  id: 'tk-portal-1',
  organization_id: 'org-1',
  property_id: 'prop-1',
  unit_id: 'unit-1',
  opened_by_tenant_id: 'tenant-1',
  title: 'Infiltração no banheiro',
  description: 'Parede próxima ao chuveiro apresentando umidade.',
  priority: 'HIGH',
  status: 'OPEN',
  cost_cents: 0,
  expense_id: null,
  resolved_at: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

const STAFF_TICKET: TicketResponse = {
  ...PORTAL_TICKET,
  id: 'tk-staff-2',
  opened_by_tenant_id: null,
  title: 'Pintura do corredor',
};

const SAMPLE_ATTACHMENT: TicketAttachmentResponse = {
  id: 'att-1',
  organization_id: 'org-1',
  entity_type: 'TICKET',
  entity_id: 'tk-portal-1',
  category: 'OTHER',
  file_name: 'vazamento-banheiro.jpg',
  content_type: 'image/jpeg',
  size_bytes: 245760,
  uploaded_by: null,
  uploaded_by_tenant_id: 'tenant-1',
  created_at: '2026-12-01T10:05:00Z',
};

describe('MaintenancePageComponent — Portal ticket visibility & attachments', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MaintenancePageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        ConfirmationService,
        { provide: LOCALE_ID, useValue: 'pt-BR' },
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function loginAs(role: UserRole): void {
    authStore.login({ email: 'staff@kitnets.com', password: 'Password123' }).subscribe();
    httpTesting.expectOne('/api/v1/auth/login').flush({
      access_token: 'staff-tok',
      token_type: 'Bearer',
      expires_at: '2026-12-03T12:00:00Z',
      user: {
        id: 'u1',
        organization_id: 'org-1',
        name: 'Equipe',
        email: 'staff@kitnets.com',
        role,
      },
    });
  }

  it('displays tenant-opened Portal badge and allows VIEWER to list and open ticket attachments via presigned URL', () => {
    loginAs('VIEWER');
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    const fixture = TestBed.createComponent(MaintenancePageComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/tickets')
      .flush({ data: [PORTAL_TICKET, STAFF_TICKET], limit: 100, offset: 0 });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/properties')
      .flush({ data: [], limit: 100, offset: 0 });
    httpTesting
      .expectOne((r) => r.url === '/api/v1/units')
      .flush({ data: [], limit: 100, offset: 0 });

    httpTesting
      .expectOne('/api/v1/tickets/tk-portal-1/attachments')
      .flush({ data: [SAMPLE_ATTACHMENT] });
    httpTesting.expectOne('/api/v1/units/unit-1/attachments').flush({ data: [] });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Aberto pelo inquilino (Portal)');
    expect(text).toContain('Anexos do Chamado');
    expect(text).toContain('vazamento-banheiro.jpg');
    expect(text).toContain('Enviado pelo inquilino');
    // VIEWER cannot create/edit/delete
    expect(text).not.toContain('Novo Chamado');

    const cmp = fixture.componentInstance as unknown as {
      openTicketAttachment: (att: TicketAttachmentResponse) => void;
    };
    cmp.openTicketAttachment(SAMPLE_ATTACHMENT);

    const presignedReq = httpTesting.expectOne('/api/v1/attachments/att-1/presigned-url');
    expect(presignedReq.request.method).toBe('GET');
    presignedReq.flush({
      attachment_id: 'att-1',
      file_name: 'vazamento-banheiro.jpg',
      content_type: 'image/jpeg',
      url: 'https://storage.local/signed/att-1',
      expires_at: '2026-12-03T12:15:00Z',
    });

    expect(openSpy).toHaveBeenCalledWith(
      'https://storage.local/signed/att-1',
      '_blank',
      'noopener,noreferrer'
    );
    openSpy.mockRestore();
  });
});
