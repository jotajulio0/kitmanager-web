import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { TabsModule } from 'primeng/tabs';
import { filter, map, startWith } from 'rxjs';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';

type SettingsTabValue = 'plan' | 'company' | 'team' | 'payments' | 'notifications';

function resolveSettingsTab(url: string): SettingsTabValue {
  if (url.includes('/settings/plan')) {
    return 'plan';
  }
  if (url.includes('/settings/company')) {
    return 'company';
  }
  if (url.includes('/settings/notifications')) {
    return 'notifications';
  }
  if (url.includes('/settings/payments') || url.includes('/settings/payment-gateway')) {
    return 'payments';
  }
  return 'team';
}

@Component({
  selector: 'km-settings-shell',
  imports: [RouterOutlet, TabsModule, KmPageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-settings-tabs {
      margin-bottom: 0.25rem;
    }
    .km-tab-label {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }
  `,
  template: `
    <div class="km-page">
      <km-page-header
        title="Configurações"
        subtitle="Gerencie membros da equipe, permissões de acesso, gateways de pagamento (Mercado Pago e Asaas) e notificações automáticas por WhatsApp."
      />

      <p-tabs
        [value]="activeTab()"
        (valueChange)="onTabChange($event)"
        styleClass="km-settings-tabs"
      >
        <p-tablist>
          <p-tab value="plan">
            <span class="km-tab-label">
              <i class="pi pi-sparkles" aria-hidden="true"></i>
              Plano e Assinatura
            </span>
          </p-tab>
          <p-tab value="company">
            <span class="km-tab-label">
              <i class="pi pi-building" aria-hidden="true"></i>
              Empresa e Marca
            </span>
          </p-tab>
          <p-tab value="team">
            <span class="km-tab-label">
              <i class="pi pi-users" aria-hidden="true"></i>
              Equipe e Permissões
            </span>
          </p-tab>
          <p-tab value="payments">
            <span class="km-tab-label">
              <i class="pi pi-credit-card" aria-hidden="true"></i>
              Gateway de Pagamentos
            </span>
          </p-tab>
          <p-tab value="notifications">
            <span class="km-tab-label">
              <i class="pi pi-whatsapp" aria-hidden="true"></i>
              Notificações (WhatsApp)
            </span>
          </p-tab>
        </p-tablist>
      </p-tabs>

      <router-outlet />
    </div>
  `,
})
export class SettingsShellComponent {
  private readonly router = inject(Router);

  protected readonly activeTab = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      startWith(null),
      map((): SettingsTabValue => resolveSettingsTab(this.router.url))
    ),
    {
      initialValue: resolveSettingsTab(this.router.url),
    }
  );

  protected onTabChange(nextValue: string | number | undefined): void {
    if (
      nextValue === 'plan' ||
      nextValue === 'company' ||
      nextValue === 'team' ||
      nextValue === 'payments' ||
      nextValue === 'notifications'
    ) {
      void this.router.navigate(['/settings', nextValue]);
    }
  }
}
