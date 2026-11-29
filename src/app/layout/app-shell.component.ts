import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { TooltipModule } from 'primeng/tooltip';
import { filter, map, startWith } from 'rxjs';
import { AuthStore } from '../core/auth/auth.store';
import { ShellAlertsStore } from '../core/state/shell-alerts.store';
import { KmStatusPillComponent } from '../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../shared/directives/has-role.directive';

interface NavItem {
  label: string;
  icon: string;
  route: string;
}

const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', icon: 'pi pi-th-large', route: '/dashboard' },
  { label: 'Empreendimentos', icon: 'pi pi-building', route: '/properties' },
  { label: 'Inquilinos', icon: 'pi pi-users', route: '/tenants' },
  { label: 'Contratos', icon: 'pi pi-file-edit', route: '/leases' },
  { label: 'Faturas', icon: 'pi pi-receipt', route: '/invoices' },
  { label: 'Despesas', icon: 'pi pi-wallet', route: '/expenses' },
  { label: 'Manutenção', icon: 'pi pi-wrench', route: '/maintenance' },
];

@Component({
  selector: 'km-app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    MenuModule,
    TooltipModule,
    HasRoleDirective,
    KmStatusPillComponent,
  ],
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShellComponent {
  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);
  protected readonly authStore = inject(AuthStore);
  protected readonly shellAlerts = inject(ShellAlertsStore);

  protected readonly navItems = PRIMARY_NAV_ITEMS;
  protected readonly sidebarCollapsed = signal(false);
  protected readonly mobileDrawerVisible = signal(false);

  protected readonly currentSection = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.resolveCurrentSection())
    ),
    { initialValue: this.resolveCurrentSection() }
  );

  protected readonly userInitials = computed(() => {
    const name = this.authStore.user()?.name?.trim();
    if (!name) {
      return 'KM';
    }
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  });

  protected readonly userMenuItems = computed<MenuItem[]>(() => {
    const currentUser = this.authStore.user();
    const items: MenuItem[] = [
      {
        label: currentUser?.email ?? 'Conta',
        items: [
          ...(this.authStore.hasRole('ADMIN')
            ? [
                {
                  label: 'Configurações',
                  icon: 'pi pi-cog',
                  command: () => void this.router.navigateByUrl('/settings'),
                },
              ]
            : []),
          {
            label: 'Sair',
            icon: 'pi pi-sign-out',
            command: () => this.logout(),
          },
        ],
      },
    ];
    return items;
  });

  protected toggleSidebarCollapse(): void {
    this.sidebarCollapsed.update((collapsed) => !collapsed);
  }

  protected openMobileDrawer(): void {
    this.mobileDrawerVisible.set(true);
  }

  protected closeMobileDrawer(): void {
    this.mobileDrawerVisible.set(false);
  }

  protected onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.shellAlerts.setSearchQuery(target?.value ?? '');
  }

  protected openAlerts(): void {
    void this.router.navigate(['/dashboard'], { fragment: 'alerts' });
  }

  protected logout(): void {
    this.closeMobileDrawer();
    this.authStore.logout().subscribe();
  }

  private resolveCurrentSection(): string {
    let route: ActivatedRoute | null = this.activatedRoute;
    let title = 'Dashboard';

    while (route) {
      const routeTitle = route.snapshot.data['sectionTitle'];
      if (typeof routeTitle === 'string' && routeTitle.length > 0) {
        title = routeTitle;
      }
      route = route.firstChild;
    }

    return title;
  }
}
