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
    title: 'Entrar — KitnetManager',
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
    title: 'Criar conta — KitnetManager',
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
        title: 'Visão Geral — KitnetManager',
        data: {
          sectionTitle: 'Visão Geral',
          sectionSubtitle: 'Acompanhe ocupação, fluxo de recebimentos e pendências da sua carteira.',
          sectionIcon: 'pi pi-th-large',
        },
      },
      {
        path: 'properties',
        loadComponent: () =>
          import('./features/placeholder/section-placeholder.component').then(
            (m) => m.SectionPlaceholderComponent
          ),
        title: 'Empreendimentos — KitnetManager',
        data: {
          sectionTitle: 'Empreendimentos',
          sectionSubtitle: 'Prédios, blocos e unidades cadastradas.',
          sectionIcon: 'pi pi-building',
        },
      },
      {
        path: 'tenants',
        loadComponent: () =>
          import('./features/placeholder/section-placeholder.component').then(
            (m) => m.SectionPlaceholderComponent
          ),
        title: 'Inquilinos — KitnetManager',
        data: {
          sectionTitle: 'Inquilinos',
          sectionSubtitle: 'Cadastro de locatários, histórico e documentos.',
          sectionIcon: 'pi pi-users',
        },
      },
      {
        path: 'leases',
        loadComponent: () =>
          import('./features/placeholder/section-placeholder.component').then(
            (m) => m.SectionPlaceholderComponent
          ),
        title: 'Contratos — KitnetManager',
        data: {
          sectionTitle: 'Contratos',
          sectionSubtitle: 'Contratos ativos, reajustes e rescisões.',
          sectionIcon: 'pi pi-file-edit',
        },
      },
      {
        path: 'billing/invoices',
        loadComponent: () =>
          import('./features/placeholder/section-placeholder.component').then(
            (m) => m.SectionPlaceholderComponent
          ),
        title: 'Faturas — KitnetManager',
        data: {
          sectionTitle: 'Faturas',
          sectionSubtitle: 'Cobranças mensais, baixas, Pix e boletos.',
          sectionIcon: 'pi pi-receipt',
        },
      },
      {
        path: 'invoices',
        redirectTo: 'billing/invoices',
        pathMatch: 'full',
      },
      {
        path: 'expenses',
        loadComponent: () =>
          import('./features/placeholder/section-placeholder.component').then(
            (m) => m.SectionPlaceholderComponent
          ),
        title: 'Despesas — KitnetManager',
        data: {
          sectionTitle: 'Despesas',
          sectionSubtitle: 'Controle de custos por empreendimento e unidade.',
          sectionIcon: 'pi pi-wallet',
        },
      },
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/placeholder/section-placeholder.component').then(
            (m) => m.SectionPlaceholderComponent
          ),
        title: 'Manutenção — KitnetManager',
        data: {
          sectionTitle: 'Manutenção',
          sectionSubtitle: 'Chamados técnicos e vistorias.',
          sectionIcon: 'pi pi-wrench',
        },
      },
      {
        path: 'settings',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () =>
          import('./features/placeholder/section-placeholder.component').then(
            (m) => m.SectionPlaceholderComponent
          ),
        title: 'Configurações — KitnetManager',
        data: {
          sectionTitle: 'Configurações',
          sectionSubtitle: 'Equipe da organização e integração de pagamentos.',
          sectionIcon: 'pi pi-cog',
        },
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
