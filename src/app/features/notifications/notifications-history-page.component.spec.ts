import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NotificationDeliveryResponse, UserRole } from '../../core/api/api-types';
import { AuthStore } from '../../core/auth/auth.store';
import { NotificationsHistoryPageComponent } from './notifications-history-page.component';

registerLocaleData(localePt, 'pt-BR');

const SAMPLE_DELIVERIES: NotificationDeliveryResponse[] = [
  {
    id: 'del-1',
    organization_id: 'org-1',
    channel: 'WHATSAPP',
    event_type: 'INVOICE_DUE_REMINDER',
    recipient_type: 'TENANT',
    tenant_id: 'ten-1',
    entity_type: 'INVOICE',
    entity_id: 'inv-1',
    recipient_masked: '+55 ** *****-4321',
    template_name: 'km_invoice_due_reminder',
    preview: '[Conteúdo anonimizado sob LGPD]',
    status: 'SENT',
    attempts: 1,
    max_attempts: 3,
    provider_message_id: 'wamid.abc123',
    last_error: null,
    sent_at: '2026-12-01T11:00:00Z',
    created_at: '2026-12-01T10:59:00Z',
  },
  {
    id: 'del-2',
    organization_id: 'org-1',
    channel: 'WHATSAPP',
    event_type: 'INVOICE_OVERDUE_OWNER',
    recipient_type: 'ADMIN',
    tenant_id: null,
    entity_type: 'INVOICE',
    entity_id: 'inv-2',
    recipient_masked: '+55 ** *****-9999',
    template_name: 'km_invoice_overdue_owner',
    preview: 'Alerta: fatura em atraso na Kitnet 04.',
    status: 'FAILED',
    attempts: 3,
    max_attempts: 3,
    provider_message_id: null,
    last_error: 'WhatsApp provider unavailable',
    sent_at: null,
    created_at: '2026-12-02T09:30:00Z',
  },
];

describe('NotificationsHistoryPageComponent', () => {
  let httpTesting: HttpTestingController;
  let authStore: AuthStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationsHistoryPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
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
      access_token: 'tok',
      token_type: 'Bearer',
      expires_at: '2026-12-03T15:00:00Z',
      user: {
        id: 'u-1',
        organization_id: 'org-1',
        name: 'Usuário',
        email: 'staff@kitnets.com',
        role,
      },
    });
  }

  it('allows VIEWER to read delivery history with LGPD masking & pt-BR translations while hiding ADMIN config button', () => {
    loginAs('VIEWER');

    const fixture = TestBed.createComponent(NotificationsHistoryPageComponent);
    fixture.detectChanges();

    const req = httpTesting.expectOne(
      (r) =>
        r.url === '/api/v1/notifications' &&
        r.params.get('limit') === '20' &&
        r.params.get('offset') === '0',
    );
    req.flush({ data: SAMPLE_DELIVERIES, limit: 20, offset: 0 });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('+55 ** *****-4321');
    expect(text).toContain('Lembrete de vencimento');
    expect(text).toContain('[Conteúdo anonimizado sob LGPD]');
    expect(text).toContain('Enviada');
    expect(text).toContain('Atraso (Proprietário)');
    expect(text).toContain('Falhou');
    expect(text).toContain('3 / 3');
    expect(text).toContain(
      'O serviço de envio do WhatsApp está temporariamente indisponível. Tente novamente em alguns minutos.',
    );
    expect(text).not.toContain('Configurar WhatsApp');
  });

  it('shows Configurar WhatsApp for ADMIN, applies filters resetting offset to 0, and paginates', () => {
    loginAs('ADMIN');

    const fixture = TestBed.createComponent(NotificationsHistoryPageComponent);
    fixture.detectChanges();

    const fullPage = Array.from({ length: 20 }, (_, i) => ({
      ...SAMPLE_DELIVERIES[0],
      id: `del-${i + 1}`,
    }));
    httpTesting
      .expectOne((r) => r.url === '/api/v1/notifications' && r.params.get('offset') === '0')
      .flush({ data: fullPage, limit: 20, offset: 0 });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain(
      'Configurar WhatsApp',
    );

    const cmp = fixture.componentInstance as unknown as {
      nextPage: () => void;
      onStatusFilterChange: (s: 'FAILED' | null) => void;
      onEventTypeFilterChange: (e: 'TEST_NOTIFICATION' | null) => void;
      onRecipientFilterChange: (r: 'ADMIN' | null) => void;
    };

    // Next page -> offset=20
    cmp.nextPage();
    httpTesting
      .expectOne((r) => r.url === '/api/v1/notifications' && r.params.get('offset') === '20')
      .flush({ data: [], limit: 20, offset: 20 });

    // Applying status filter resets offset to 0
    cmp.onStatusFilterChange('FAILED');
    httpTesting
      .expectOne(
        (r) =>
          r.url === '/api/v1/notifications' &&
          r.params.get('status') === 'FAILED' &&
          r.params.get('offset') === '0',
      )
      .flush({ data: [SAMPLE_DELIVERIES[1]], limit: 20, offset: 0 });

    cmp.onEventTypeFilterChange('TEST_NOTIFICATION');
    httpTesting
      .expectOne(
        (r) =>
          r.url === '/api/v1/notifications' &&
          r.params.get('status') === 'FAILED' &&
          r.params.get('event_type') === 'TEST_NOTIFICATION',
      )
      .flush({ data: [], limit: 20, offset: 0 });

    cmp.onRecipientFilterChange('ADMIN');
    httpTesting
      .expectOne(
        (r) =>
          r.url === '/api/v1/notifications' &&
          r.params.get('status') === 'FAILED' &&
          r.params.get('event_type') === 'TEST_NOTIFICATION' &&
          r.params.get('recipient_type') === 'ADMIN',
      )
      .flush({ data: [], limit: 20, offset: 0 });
  });

  it('renders CHARGE_ISSUED event label, Pix badge, and escapes preview strictly as plain text', () => {
    loginAs('VIEWER');
    const fixture = TestBed.createComponent(NotificationsHistoryPageComponent);
    fixture.detectChanges();

    httpTesting
      .expectOne((r) => r.url === '/api/v1/notifications')
      .flush({
        data: [
          {
            ...SAMPLE_DELIVERIES[0],
            id: 'del-charge-1',
            event_type: 'CHARGE_ISSUED',
            template_name: 'kitmanager_charge_issued_pix',
            preview: 'Cobrança Pix <img src=x onerror=alert(1)> Copia e Cola: 000201...',
          },
        ],
        limit: 20,
        offset: 0,
      });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Cobrança enviada (Pix/Boleto)');
    expect(host.textContent).toContain('Pix');
    expect(host.textContent).toContain('Cobrança Pix <img src=x onerror=alert(1)>');
    expect(host.querySelector('img[src="x"]')).toBeNull();
  });

  it('renders pt-BR labels for SIGNATURE_REQUESTED, SIGNATURE_COMPLETED, SIGNATURE_ENVELOPE, and redacted previews', () => {
    loginAs('VIEWER');
    const fixture = TestBed.createComponent(NotificationsHistoryPageComponent);
    fixture.detectChanges();

    const sigRequested = {
      ...SAMPLE_DELIVERIES[0],
      id: 'del-sig-1',
      event_type: 'SIGNATURE_REQUESTED',
      entity_type: 'SIGNATURE_ENVELOPE',
      template_name: 'kitmanager_signature_requested',
      preview:
        'Você tem um contrato para assinar em https://app.kitmanager.com.br/sign/[REDACTED].',
    } as unknown as NotificationDeliveryResponse;

    const sigCompleted = {
      ...SAMPLE_DELIVERIES[0],
      id: 'del-sig-2',
      event_type: 'SIGNATURE_COMPLETED',
      entity_type: 'SIGNATURE_ENVELOPE',
      template_name: 'kitmanager_signature_completed',
      preview: 'Todas as partes assinaram o contrato. PDF selado disponível no portal.',
    } as unknown as NotificationDeliveryResponse;

    httpTesting
      .expectOne((r) => r.url === '/api/v1/notifications')
      .flush({ data: [sigRequested, sigCompleted], limit: 20, offset: 0 });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Convite de assinatura eletrônica');
    expect(host.textContent).toContain('Assinatura eletrônica concluída');
    expect(host.textContent).toContain('Assinatura');
    expect(host.textContent).toContain('/sign/[REDACTED]');
    expect(host.textContent).not.toContain('SIGNATURE_REQUESTED');
    expect(host.textContent).not.toContain('SIGNATURE_COMPLETED');

    const cmp = fixture.componentInstance as unknown as {
      openDetail: (d: NotificationDeliveryResponse) => void;
      onEventTypeFilterChange: (e: string | null) => void;
    };
    cmp.openDetail(sigRequested);
    fixture.detectChanges();
    expect(host.textContent).toContain('Envelope de Assinatura');
    expect(host.textContent).not.toContain('SIGNATURE_ENVELOPE');

    cmp.onEventTypeFilterChange('SIGNATURE_REQUESTED');
    httpTesting
      .expectOne(
        (r) =>
          r.url === '/api/v1/notifications' && r.params.get('event_type') === 'SIGNATURE_REQUESTED',
      )
      .flush({ data: [sigRequested], limit: 20, offset: 0 });
  });
});
