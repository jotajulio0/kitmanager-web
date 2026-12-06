import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  NotificationsService,
  chargeTemplateBadgeLabel,
  mapTestNotificationError,
  notificationDeliveryStatusMeta,
  notificationEventLabel,
  notificationRecipientLabel,
} from './notifications.service';

describe('NotificationsService & pt-BR mappers', () => {
  let service: NotificationsService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NotificationsService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('calls GET/PUT /api/v1/settings/notifications and POST /api/v1/settings/notifications/test', () => {
    service.getSettings().subscribe();
    const getReq = httpTesting.expectOne('/api/v1/settings/notifications');
    expect(getReq.request.method).toBe('GET');
    getReq.flush({});

    service
      .updateSettings({
        whatsapp_enabled: true,
        admin_whatsapp_enabled: true,
        admin_whatsapp_phone: '11987654321',
        notify_invoice_issued: true,
        notify_invoice_due_reminder: true,
        due_reminder_first_days: 7,
        due_reminder_second_days: 1,
        notify_payment_confirmed_tenant: true,
        notify_payment_confirmed_owner: true,
        notify_invoice_overdue_tenant: true,
        notify_invoice_overdue_owner: true,
        notify_lease_readjustment_owner: true,
        lease_readjustment_days_before: 30,
        notify_lease_expiring_owner: true,
        lease_expiring_days_before: 30,
      })
      .subscribe();
    const putReq = httpTesting.expectOne('/api/v1/settings/notifications');
    expect(putReq.request.method).toBe('PUT');
    putReq.flush({});

    service.sendTest().subscribe();
    const testReq = httpTesting.expectOne('/api/v1/settings/notifications/test');
    expect(testReq.request.method).toBe('POST');
    testReq.flush({});
  });

  it('builds filtered query params for GET /api/v1/notifications', () => {
    service
      .listDeliveries({
        status: 'FAILED',
        eventType: 'INVOICE_DUE_REMINDER',
        recipientType: 'TENANT',
        limit: 50,
        offset: 20,
      })
      .subscribe();

    const req = httpTesting.expectOne((r) => r.url === '/api/v1/notifications');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('status')).toBe('FAILED');
    expect(req.request.params.get('event_type')).toBe('INVOICE_DUE_REMINDER');
    expect(req.request.params.get('recipient_type')).toBe('TENANT');
    expect(req.request.params.get('limit')).toBe('50');
    expect(req.request.params.get('offset')).toBe('20');
    req.flush({ data: [], limit: 50, offset: 20 });
  });

  it('maps event types, recipient types, and delivery statuses to pt-BR', () => {
    expect(notificationEventLabel('INVOICE_ISSUED')).toBe('Fatura emitida');
    expect(notificationEventLabel('CHARGE_ISSUED')).toBe('Cobrança enviada (Pix/Boleto)');
    expect(notificationEventLabel('LEASE_READJUSTED')).toBe('Reajuste de aluguel');
    expect(notificationEventLabel('TEST_NOTIFICATION')).toBe('Mensagem de teste');
    expect(chargeTemplateBadgeLabel('kitmanager_charge_issued_pix')).toBe('Pix');
    expect(chargeTemplateBadgeLabel('kitmanager_charge_issued_boleto')).toBe('Boleto');
    expect(chargeTemplateBadgeLabel('kitmanager_lease_readjusted')).toBe('Reajuste');
    expect(chargeTemplateBadgeLabel('km_invoice_due_reminder')).toBeNull();
    expect(notificationRecipientLabel('TENANT')).toBe('Inquilino');
    expect(notificationRecipientLabel('ADMIN')).toBe('Administrador');
    expect(notificationDeliveryStatusMeta('SENT')).toEqual({ label: 'Enviada', tone: 'success' });
    expect(notificationDeliveryStatusMeta('FAILED')).toEqual({ label: 'Falhou', tone: 'danger' });
  });

  it('maps test notification 429 quota, 429 rate-limit, 422 rejection, 503 outage, and offline status 0', () => {
    const quota = mapTestNotificationError(
      new HttpErrorResponse({
        status: 429,
        error: { detail: 'Monthly WhatsApp quota reached' },
      }),
    );
    expect(quota.detail).toBe('O limite mensal de envios de WhatsApp da organização foi atingido.');

    const rateLimit = mapTestNotificationError(
      new HttpErrorResponse({
        status: 429,
        error: { detail: 'Too many requests' },
      }),
    );
    expect(rateLimit.detail).toBe(
      'Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.',
    );

    const providerDown = mapTestNotificationError(
      new HttpErrorResponse({
        status: 503,
        error: { detail: 'Meta API unavailable' },
      }),
    );
    expect(providerDown.detail).toBe(
      'O serviço de envio do WhatsApp está temporariamente indisponível. Tente novamente em alguns minutos.',
    );

    const rejected = mapTestNotificationError(
      new HttpErrorResponse({
        status: 422,
        error: { detail: 'Provider rejected WhatsApp recipient' },
      }),
    );
    expect(rejected.detail).toBe(
      'O provedor do WhatsApp recusou a mensagem de teste. Verifique se o número cadastrado possui conta ativa no WhatsApp.',
    );

    const offline = mapTestNotificationError(new HttpErrorResponse({ status: 0 }));
    expect(offline.detail).toBe(
      'Não foi possível comunicar com a API. Verifique sua conexão e tente novamente.',
    );
  });
});
