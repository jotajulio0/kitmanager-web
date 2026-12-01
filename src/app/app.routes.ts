import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { guestGuard } from './core/auth/guest.guard';
import { roleGuard } from './core/auth/role.guard';
import { portalAuthGuard } from './core/portal-auth/portal-auth.guard';
import { portalGuestGuard } from './core/portal-auth/portal-guest.guard';
import { portalPasswordChangedGuard } from './core/portal-auth/portal-password-changed.guard';

export const routes: Routes = [
  // Isolated Tenant Portal routes (strictly separated from staff auth)
  {
    path: 'portal/login',
    canActivate: [portalGuestGuard],
    loadComponent: () =>
      import('./features/portal/auth/portal-login.component').then((m) => m.PortalLoginComponent),
    title: 'Portal do Inquilino · Entrar',
  },
  {
    path: 'portal/change-password',
    canActivate: [portalAuthGuard],
    loadComponent: () =>
      import('./features/portal/auth/portal-change-password.component').then(
        (m) => m.PortalChangePasswordComponent
      ),
    title: 'Portal do Inquilino · Alterar Senha',
  },
  {
    path: 'portal',
    canActivate: [portalAuthGuard, portalPasswordChangedGuard],
    loadComponent: () =>
      import('./features/portal/layout/portal-shell.component').then((m) => m.PortalShellComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'home',
      },
      {
        path: 'home',
        loadComponent: () =>
          import('./features/portal/pages/portal-placeholder-page.component').then(
            (m) => m.PortalPlaceholderPageComponent
          ),
        title: 'Portal do Inquilino · Início',
        data: {
          icon: 'pi pi-home',
          heading: 'Início do Portal',
          description:
            'Aqui você acompanhará o resumo do seu contrato, próxima fatura e chamados em aberto.',
        },
      },
      {
        path: 'invoices',
        loadComponent: () =>
          import('./features/portal/pages/portal-placeholder-page.component').then(
            (m) => m.PortalPlaceholderPageComponent
          ),
        title: 'Portal do Inquilino · Faturas',
        data: {
          icon: 'pi pi-receipt',
          heading: 'Minhas Faturas',
          description:
            'Em breve você poderá consultar faturas, emitir 2ª via Pix/Boleto e baixar recibos pagos.',
        },
      },
      {
        path: 'leases',
        loadComponent: () =>
          import('./features/portal/pages/portal-placeholder-page.component').then(
            (m) => m.PortalPlaceholderPageComponent
          ),
        title: 'Portal do Inquilino · Contrato',
        data: {
          icon: 'pi pi-file-edit',
          heading: 'Meu Contrato',
          description:
            'Em breve você poderá visualizar os detalhes da locação e baixar o contrato em PDF.',
        },
      },
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/portal/pages/portal-placeholder-page.component').then(
            (m) => m.PortalPlaceholderPageComponent
          ),
        title: 'Portal do Inquilino · Manutenção',
        data: {
          icon: 'pi pi-wrench',
          heading: 'Chamados de Manutenção',
          description:
            'Em breve você poderá abrir novos chamados de manutenção com fotos e acompanhar o andamento.',
        },
      },
    ],
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
    title: 'Entrar',
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
    title: 'Criar conta',
  },
  {
    path: '',
    loadComponent: () =>
      import('./layout/app-shell.component').then((m) => m.AppShellComponent),
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
        title: 'Dashboard',
        data: { sectionTitle: 'Visão Geral' },
      },
      {
        path: 'properties',
        loadComponent: () =>
          import('./features/properties/properties-page.component').then(
            (m) => m.PropertiesPageComponent
          ),
        title: 'Imóveis',
        data: { sectionTitle: 'Imóveis' },
      },
      {
        path: 'tenants',
        loadComponent: () =>
          import('./features/tenants/tenants-page.component').then(
            (m) => m.TenantsPageComponent
          ),
        title: 'Inquilinos',
        data: { sectionTitle: 'Inquilinos' },
      },
      {
        path: 'leases',
        loadComponent: () =>
          import('./features/leases/leases-page.component').then((m) => m.LeasesPageComponent),
        title: 'Contratos',
        data: { sectionTitle: 'Contratos' },
      },
      {
        path: 'billing/invoices',
        loadComponent: () =>
          import('./features/billing/invoices/invoices-page.component').then(
            (m) => m.InvoicesPageComponent
          ),
        title: 'Faturas',
        data: { sectionTitle: 'Faturas' },
      },
      {
        path: 'invoices',
        redirectTo: 'billing/invoices',
        pathMatch: 'full',
      },
      {
        path: 'expenses',
        loadComponent: () =>
          import('./features/billing/expenses/expenses-page.component').then(
            (m) => m.ExpensesPageComponent
          ),
        title: 'Despesas',
        data: { sectionTitle: 'Despesas' },
      },
      {
        path: 'billing/expenses',
        redirectTo: 'expenses',
        pathMatch: 'full',
      },
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/maintenance/maintenance-page.component').then(
            (m) => m.MaintenancePageComponent
          ),
        title: 'Manutenção',
        data: { sectionTitle: 'Manutenção' },
      },
      {
        path: 'settings',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () =>
          import('./features/settings/settings-shell.component').then(
            (m) => m.SettingsShellComponent
          ),
        data: { sectionTitle: 'Configurações' },
        children: [
          {
            path: '',
            pathMatch: 'full',
            redirectTo: 'team',
          },
          {
            path: 'team',
            loadComponent: () =>
              import('./features/settings/team-settings.component').then(
                (m) => m.TeamSettingsComponent
              ),
            title: 'Equipe e Permissões',
            data: { sectionTitle: 'Configurações · Equipe' },
          },
          {
            path: 'payments',
            loadComponent: () =>
              import('./features/settings/payment-gateway-settings.component').then(
                (m) => m.PaymentGatewaySettingsComponent
              ),
            title: 'Gateway Asaas',
            data: { sectionTitle: 'Configurações · Pagamentos (Asaas)' },
          },
        ],
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
