import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { TabsModule } from 'primeng/tabs';
import { filter, map, startWith } from 'rxjs';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';

type SettingsTabValue = 'team' | 'payments';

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
        subtitle="Gerencie membros da equipe, permissões de acesso e a integração de pagamentos Asaas."
      />

      <p-tabs
        [value]="activeTab()"
        (valueChange)="onTabChange($event)"
        styleClass="km-settings-tabs"
      >
        <p-tablist>
          <p-tab value="team">
            <span class="km-tab-label">
              <i class="pi pi-users" aria-hidden="true"></i>
              Equipe e Permissões
            </span>
          </p-tab>
          <p-tab value="payments">
            <span class="km-tab-label">
              <i class="pi pi-credit-card" aria-hidden="true"></i>
              Gateway de Pagamentos (Asaas)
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
      map((): SettingsTabValue => (this.router.url.includes('/settings/payments') ? 'payments' : 'team'))
    ),
    {
      initialValue: (this.router.url.includes('/settings/payments')
        ? 'payments'
        : 'team') as SettingsTabValue,
    }
  );

  protected onTabChange(nextValue: string | number | undefined): void {
    if (nextValue === 'team' || nextValue === 'payments') {
      void this.router.navigate(['/settings', nextValue]);
    }
  }
}
