import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { NotificationConfigResponse } from '../../core/api/api-types';
import { NotificationSettingsComponent } from './notification-settings.component';

registerLocaleData(localePt, 'pt-BR');

const BASE_CONFIG: NotificationConfigResponse = {
  organization_id: 'org-1',
  whatsapp_enabled: true,
  admin_whatsapp_enabled: true,
  admin_whatsapp_phone: '5511987654321',
  admin_whatsapp_phone_masked: '+55 ** *****-4321',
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
  monthly_whatsapp_quota: 500,
  monthly_whatsapp_sent: 120,
  asaas_notifications_conflict: true,
  is_default: false,
  updated_at: '2026-12-01T10:00:00Z',
};

describe('NotificationSettingsComponent', () => {
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationSettingsComponent],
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

  it('renders platform-managed notice, Asaas conflict banner, and read-only monthly quota', () => {
    const fixture = TestBed.createComponent(NotificationSettingsComponent);
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/settings/notifications').flush(BASE_CONFIG);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('WhatsApp gerenciado pela plataforma KitnetManager');
    expect(text).toContain('não precisa conectar um WhatsApp pessoal');
    expect(text).toContain('risco de notificações duplicadas');
    expect(text).toContain('Configurar Gateway Asaas');
    expect(text).toContain('120 / 500 enviadas');
    expect(text).toContain('+55 ** *****-4321');
  });

  it('validates admin phone when admin alerts enabled and enforces second reminder < first reminder', () => {
    const fixture = TestBed.createComponent(NotificationSettingsComponent);
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/settings/notifications').flush({
      ...BASE_CONFIG,
      admin_whatsapp_phone: null,
      admin_whatsapp_phone_masked: undefined,
      asaas_notifications_conflict: false,
    });
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      form: {
        controls: {
          admin_whatsapp_phone: { setValue: (v: string) => void };
          due_reminder_first_days: { setValue: (v: number) => void };
          due_reminder_second_days: { setValue: (v: number | null) => void };
          enable_second_due_reminder: { setValue: (v: boolean) => void };
        };
      };
      onSubmit: () => void;
      getAdminPhoneError: () => string | null;
      getSecondReminderError: () => string | null;
    };

    // Missing phone must block submission
    cmp.onSubmit();
    fixture.detectChanges();
    expect(httpTesting.match('/api/v1/settings/notifications').length).toBe(0);
    expect(cmp.getAdminPhoneError()).toBe(
      'Informe o número de WhatsApp do administrador para ativar alertas administrativos.'
    );

    // Invalid phone format must block submission
    cmp.form.controls.admin_whatsapp_phone.setValue('1234');
    cmp.onSubmit();
    fixture.detectChanges();
    expect(cmp.getAdminPhoneError()).toBe(
      'Informe um número de WhatsApp brasileiro válido com DDD (ex.: (11) 98765-4321).'
    );

    // Valid phone, invalid second >= first milestone must block submission
    cmp.form.controls.admin_whatsapp_phone.setValue('(11) 98765-4321');
    cmp.form.controls.due_reminder_first_days.setValue(5);
    cmp.form.controls.due_reminder_second_days.setValue(5);
    cmp.onSubmit();
    fixture.detectChanges();
    expect(httpTesting.match('/api/v1/settings/notifications').length).toBe(0);
    expect(cmp.getSecondReminderError()).toBe(
      'O segundo lembrete deve ocorrer menos dias antes do vencimento do que o primeiro.'
    );
  });

  it('sends strict UpsertNotificationConfigRequest without read-only fields and supports null 2nd reminder', () => {
    const fixture = TestBed.createComponent(NotificationSettingsComponent);
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/settings/notifications').flush(BASE_CONFIG);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      form: {
        controls: {
          enable_second_due_reminder: { setValue: (v: boolean) => void };
          due_reminder_first_days: { setValue: (v: number) => void };
        };
      };
      onSubmit: () => void;
    };

    cmp.form.controls.enable_second_due_reminder.setValue(false);
    cmp.form.controls.due_reminder_first_days.setValue(10);
    cmp.onSubmit();

    const putReq = httpTesting.expectOne('/api/v1/settings/notifications');
    expect(putReq.request.method).toBe('PUT');

    const body = putReq.request.body as Record<string, unknown>;
    expect(body['due_reminder_first_days']).toBe(10);
    expect(body['due_reminder_second_days']).toBeNull();

    // Ensure server-controlled read-only fields & UI-only fields are NEVER sent
    expect(body).not.toHaveProperty('organization_id');
    expect(body).not.toHaveProperty('monthly_whatsapp_quota');
    expect(body).not.toHaveProperty('monthly_whatsapp_sent');
    expect(body).not.toHaveProperty('asaas_notifications_conflict');
    expect(body).not.toHaveProperty('admin_whatsapp_phone_masked');
    expect(body).not.toHaveProperty('is_default');
    expect(body).not.toHaveProperty('updated_at');
    expect(body).not.toHaveProperty('enable_second_due_reminder');

    putReq.flush({ ...BASE_CONFIG, due_reminder_first_days: 10, due_reminder_second_days: null });
    fixture.detectChanges();
  });

  it('sends test notification, renders escaped preview safely, and maps 429/503 errors to pt-BR', () => {
    const fixture = TestBed.createComponent(NotificationSettingsComponent);
    fixture.detectChanges();

    httpTesting.expectOne('/api/v1/settings/notifications').flush(BASE_CONFIG);
    fixture.detectChanges();

    const cmp = fixture.componentInstance as unknown as {
      sendTestNotification: () => void;
      testResult: () => { preview: string } | null;
      testDialogVisible: () => boolean;
      testError: () => { detail: string } | null;
      config: () => NotificationConfigResponse | null;
    };

    cmp.sendTestNotification();
    const postReq = httpTesting.expectOne('/api/v1/settings/notifications/test');
    expect(postReq.request.method).toBe('POST');
    postReq.flush({
      delivery_id: 'del-1',
      status: 'SENT',
      provider_message_id: 'wamid.123',
      recipient_masked: '+55 ** *****-4321',
      template_name: 'km_test_notification',
      preview: 'Teste <b>KitnetManager</b> enviado com sucesso.',
    });
    fixture.detectChanges();

    expect(cmp.testDialogVisible()).toBe(true);
    expect(cmp.testResult()?.preview).toBe('Teste <b>KitnetManager</b> enviado com sucesso.');
    expect(cmp.config()?.monthly_whatsapp_sent).toBe(121);

    // 503 provider unavailable
    cmp.sendTestNotification();
    httpTesting.expectOne('/api/v1/settings/notifications/test').flush(
      { title: 'Service Unavailable', status: 503, detail: 'Meta provider unavailable' },
      { status: 503, statusText: 'Service Unavailable' }
    );
    fixture.detectChanges();
    expect(cmp.testError()?.detail).toBe(
      'O serviço de envio do WhatsApp está temporariamente indisponível. Tente novamente em alguns minutos.'
    );

    // 429 quota reached
    cmp.sendTestNotification();
    httpTesting.expectOne('/api/v1/settings/notifications/test').flush(
      { title: 'Too Many Requests', status: 429, detail: 'Monthly WhatsApp quota reached' },
      { status: 429, statusText: 'Too Many Requests' }
    );
    fixture.detectChanges();
    expect(cmp.testError()?.detail).toBe(
      'O limite mensal de envios de WhatsApp da organização foi atingido.'
    );
  });
});
