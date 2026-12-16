import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  ActivatedRouteSnapshot,
  Data,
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
import { Popover, PopoverModule } from 'primeng/popover';
import { TooltipModule } from 'primeng/tooltip';
import { filter } from 'rxjs';
import { AuthStore } from '../core/auth/auth.store';
import { DashboardAlertsStore } from '../core/state/dashboard-alerts.store';
import { ShellAlertsStore } from '../core/state/shell-alerts.store';
import { SubscriptionStore } from '../core/subscription/subscription.store';
import { ThemeStore } from '../core/theme/theme.store';
import { KmStatusPillComponent } from '../shared/components/status-pill/km-status-pill.component';
import { KmThemeToggleComponent } from '../shared/components/theme-toggle/km-theme-toggle.component';
import { HasRoleDirective } from '../shared/directives/has-role.directive';
import { CentsToBrlPipe } from '../shared/pipes/cents-to-brl.pipe';

interface NavItem {
  label: string;
  icon: string;
  route: string;
}

const DEFAULT_SECTION_LABEL = 'Visão Geral';

const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', icon: 'pi pi-th-large', route: '/dashboard' },
  { label: 'Empreendimentos', icon: 'pi pi-building', route: '/properties' },
  { label: 'Inquilinos', icon: 'pi pi-users', route: '/tenants' },
  { label: 'Contratos', icon: 'pi pi-file-edit', route: '/leases' },
  { label: 'Assinaturas', icon: 'pi pi-verified', route: '/signatures' },
  { label: 'Faturas', icon: 'pi pi-receipt', route: '/billing/invoices' },
  { label: 'Despesas', icon: 'pi pi-wallet', route: '/expenses' },
  { label: 'Relatórios', icon: 'pi pi-chart-line', route: '/reports' },
  { label: 'Manutenção', icon: 'pi pi-wrench', route: '/maintenance' },
  { label: 'Notificações', icon: 'pi pi-whatsapp', route: '/notifications' },
];

const URL_SECTION_FALLBACKS: readonly { prefix: string; label: string }[] = [
  { prefix: '/settings/plan', label: 'Configurações · Plano e Assinatura' },
  { prefix: '/settings/company', label: 'Configurações · Empresa' },
  { prefix: '/settings/notifications', label: 'Configurações · Notificações (WhatsApp)' },
  { prefix: '/settings/payment-gateway', label: 'Configurações · Gateway de Pagamentos' },
  { prefix: '/settings/payments', label: 'Configurações · Gateway de Pagamentos' },
  { prefix: '/settings/team', label: 'Configurações · Equipe' },
  { prefix: '/settings', label: 'Configurações' },
  { prefix: '/reports/projections', label: 'Inteligência Financeira · Projeções (12 meses)' },
  { prefix: '/reports/cashflow', label: 'Inteligência Financeira · Fluxo de Caixa' },
  { prefix: '/reports/profitability', label: 'Inteligência Financeira · Rentabilidade & ROI' },
  { prefix: '/reports/delinquency', label: 'Inteligência Financeira · Inadimplência' },
  {
    prefix: '/reports/financial-statement',
    label: 'Inteligência Financeira · Demonstrativo Financeiro',
  },
  { prefix: '/reports/tax-summary', label: 'Inteligência Financeira · IRPF / Carnê-Leão' },
  { prefix: '/reports/economic-indices', label: 'Inteligência Financeira · Índices Econômicos' },
  { prefix: '/reports', label: 'Inteligência Financeira' },
  { prefix: '/notifications', label: 'Notificações' },
  { prefix: '/billing/invoices', label: 'Faturas' },
  { prefix: '/invoices', label: 'Faturas' },
  { prefix: '/billing/expenses', label: 'Despesas' },
  { prefix: '/expenses', label: 'Despesas' },
  { prefix: '/properties', label: 'Empreendimentos' },
  { prefix: '/tenants', label: 'Inquilinos' },
  { prefix: '/leases', label: 'Contratos' },
  { prefix: '/signatures', label: 'Assinaturas' },
  { prefix: '/maintenance', label: 'Manutenção' },
  { prefix: '/dashboard', label: 'Visão Geral' },
];

@Component({
  selector: 'km-app-shell',
  imports: [
    DatePipe,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    MenuModule,
    PopoverModule,
    TooltipModule,
    HasRoleDirective,
    KmStatusPillComponent,
    KmThemeToggleComponent,
    CentsToBrlPipe,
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
  protected readonly dashboardAlerts = inject(DashboardAlertsStore);
  protected readonly subscriptionStore = inject(SubscriptionStore);
  protected readonly themeStore = inject(ThemeStore);

  protected readonly navItems = PRIMARY_NAV_ITEMS;
  protected readonly sidebarCollapsed = signal(false);
  protected readonly mobileDrawerVisible = signal(false);
  protected readonly currentSection = signal<string>(DEFAULT_SECTION_LABEL);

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
    const isDark = this.themeStore.isDark();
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
            label: isDark ? 'Modo claro' : 'Modo escuro',
            icon: isDark ? 'pi pi-sun' : 'pi pi-moon',
            styleClass: 'km-menu-mobile-only',
            command: () => this.themeStore.toggle(),
          },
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

  constructor() {
    this.currentSection.set(this.resolveCurrentSection());
    this.subscriptionStore.ensureLoaded();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.currentSection.set(this.resolveCurrentSection());
      });
  }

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

  protected toggleAlertsPopover(event: Event, popover: Popover): void {
    popover.toggle(event);
    if (!this.dashboardAlerts.loaded()) {
      this.dashboardAlerts.refresh();
    }
  }

  protected navigateToInvoiceAlert(invoiceId: string, popover: Popover): void {
    popover.hide();
    void this.router.navigate(['/billing/invoices'], { queryParams: { invoiceId } });
  }

  protected navigateToLeaseAlert(
    leaseId: string,
    popover: Popover,
    openReadjustment = false,
  ): void {
    popover.hide();
    void this.router.navigate(['/leases'], {
      queryParams: openReadjustment ? { leaseId, action: 'readjust' } : { leaseId },
    });
  }

  protected readjustmentIndexLabel(index: string): string {
    switch (index) {
      case 'FIXED':
        return 'Valor fixo';
      case 'IGPM':
        return 'IGP-M';
      case 'IPCA':
        return 'IPCA';
      case 'INPC':
        return 'INPC';
      default:
        return index;
    }
  }

  protected logout(): void {
    this.closeMobileDrawer();
    this.dashboardAlerts.clear();
    this.subscriptionStore.clear();
    this.authStore.logout().subscribe();
  }

  resolveCurrentSection(): string {
    const fromRouterSnapshot = this.extractSectionFromSnapshot(
      this.router.routerState?.snapshot?.root,
    );
    if (fromRouterSnapshot) {
      return fromRouterSnapshot;
    }

    const fromActivatedRoute = this.extractSectionFromActivatedRoute(this.activatedRoute);
    if (fromActivatedRoute) {
      return fromActivatedRoute;
    }

    return this.resolveSectionFromUrl(this.router.url) ?? DEFAULT_SECTION_LABEL;
  }

  private extractSectionFromSnapshot(
    root: ActivatedRouteSnapshot | null | undefined,
  ): string | null {
    let current: ActivatedRouteSnapshot | null | undefined = root;
    let resolved: string | null = null;

    while (current) {
      const label = this.readSectionLabel(current);
      if (label) {
        resolved = label;
      }
      current = current.firstChild;
    }

    return resolved;
  }

  private extractSectionFromActivatedRoute(root: ActivatedRoute | null | undefined): string | null {
    let current: ActivatedRoute | null | undefined = root;
    let resolved: string | null = null;

    while (current) {
      const label =
        this.readSectionLabel(current.snapshot) ??
        this.readSectionFromData(current.routeConfig?.data);
      if (label) {
        resolved = label;
      }
      current = current.firstChild;
    }

    return resolved;
  }

  private readSectionLabel(snapshot: ActivatedRouteSnapshot | null | undefined): string | null {
    return (
      this.readSectionFromData(snapshot?.data) ??
      this.readSectionFromData(snapshot?.routeConfig?.data)
    );
  }

  private readSectionFromData(data: Data | null | undefined): string | null {
    const candidate = data?.['sectionTitle'] ?? data?.['section'] ?? data?.['title'];
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
    return null;
  }

  private resolveSectionFromUrl(url: string | null | undefined): string | null {
    if (!url) {
      return null;
    }
    const cleanPath = url.split(/[?#]/)[0] ?? '';
    const match = URL_SECTION_FALLBACKS.find(
      (entry) => cleanPath === entry.prefix || cleanPath.startsWith(`${entry.prefix}/`),
    );
    return match?.label ?? null;
  }
}
