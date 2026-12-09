import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { MenuModule } from 'primeng/menu';
import { PortalAuthStore } from '../../../core/portal-auth/portal-auth.store';
import { ThemeStore } from '../../../core/theme/theme.store';
import { KmThemeToggleComponent } from '../../../shared/components/theme-toggle/km-theme-toggle.component';

interface PortalNavItem {
  label: string;
  route: string;
  icon: string;
}

@Component({
  selector: 'km-portal-shell',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    ButtonModule,
    DrawerModule,
    MenuModule,
    KmThemeToggleComponent,
  ],
  templateUrl: './portal-shell.component.html',
  styleUrl: './portal-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortalShellComponent implements OnInit {
  protected readonly portalAuthStore = inject(PortalAuthStore);
  protected readonly themeStore = inject(ThemeStore);
  private readonly router = inject(Router);

  protected readonly mobileDrawerVisible = signal(false);

  protected readonly navItems: readonly PortalNavItem[] = [
    { label: 'Início', route: '/portal/home', icon: 'pi pi-home' },
    { label: 'Faturas', route: '/portal/invoices', icon: 'pi pi-receipt' },
    { label: 'Contrato', route: '/portal/leases', icon: 'pi pi-file-edit' },
    { label: 'Assinaturas', route: '/portal/signatures', icon: 'pi pi-verified' },
    { label: 'Manutenção', route: '/portal/maintenance', icon: 'pi pi-wrench' },
  ];

  protected readonly tenantInitials = computed(() => {
    const name = this.portalAuthStore.tenantProfile()?.fullName?.trim() ?? '';
    if (!name) {
      return 'IN';
    }
    const parts = name.split(/\s+/);
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  });

  protected readonly userMenuItems = computed<MenuItem[]>(() => {
    const isDark = this.themeStore.isDark();
    return [
      {
        label: this.portalAuthStore.tenantProfile()?.email ?? 'Minha conta',
        disabled: true,
      },
      { separator: true },
      {
        label: 'Notificações WhatsApp',
        icon: 'pi pi-whatsapp',
        command: () => this.goToNotificationsPreferences(),
      },
      {
        label: 'Alterar senha',
        icon: 'pi pi-key',
        command: () => {
          void this.router.navigateByUrl('/portal/change-password');
        },
      },
      {
        label: isDark ? 'Modo claro' : 'Modo escuro',
        icon: isDark ? 'pi pi-sun' : 'pi pi-moon',
        styleClass: 'km-menu-mobile-only-sm',
        command: () => this.themeStore.toggle(),
      },
      {
        label: 'Sair',
        icon: 'pi pi-sign-out',
        command: () => this.logout(),
      },
    ];
  });

  ngOnInit(): void {
    const profile = this.portalAuthStore.tenantProfile();
    if (!profile?.organizationName || profile.whatsappNotificationsEnabled === null) {
      this.portalAuthStore.loadProfile().subscribe();
    }
  }

  protected openMobileDrawer(): void {
    this.mobileDrawerVisible.set(true);
  }

  protected closeMobileDrawer(): void {
    this.mobileDrawerVisible.set(false);
  }

  protected goToNotificationsPreferences(): void {
    this.closeMobileDrawer();
    void this.router.navigate(['/portal/home'], { fragment: 'notificacoes' }).then(() => {
      if (typeof document !== 'undefined') {
        document.getElementById('notificacoes')?.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }

  protected goToChangePassword(): void {
    this.closeMobileDrawer();
    void this.router.navigateByUrl('/portal/change-password');
  }

  protected logout(): void {
    this.closeMobileDrawer();
    this.portalAuthStore.logout().subscribe();
  }
}
