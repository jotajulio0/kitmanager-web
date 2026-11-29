import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { guestGuard } from './core/auth/guest.guard';
import { roleGuard } from './core/auth/role.guard';

export const routes: Routes = [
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
        title: 'Empreendimentos',
        data: { sectionTitle: 'Empreendimentos' },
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
