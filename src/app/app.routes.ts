import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { guestGuard } from './core/auth/guest.guard';
import { roleGuard } from './core/auth/role.guard';
import { portalAuthGuard } from './core/portal-auth/portal-auth.guard';
import { portalGuestGuard } from './core/portal-auth/portal-guest.guard';
import { portalPasswordChangedGuard } from './core/portal-auth/portal-password-changed.guard';

export const routes: Routes = [
  // Unauthenticated Public Electronic Signature routes (strictly outside Staff & Portal guards)
  {
    path: 'sign/:token',
    loadComponent: () =>
      import('./features/public-signatures/public-sign-page.component').then(
        (m) => m.PublicSignPageComponent,
      ),
    title: 'Assinatura Eletrônica',
  },
  {
    path: 'verify',
    loadComponent: () =>
      import('./features/public-signatures/public-verify-page.component').then(
        (m) => m.PublicVerifyPageComponent,
      ),
    title: 'Verificar Autenticidade',
  },
  {
    path: 'verify/:hash',
    loadComponent: () =>
      import('./features/public-signatures/public-verify-page.component').then(
        (m) => m.PublicVerifyPageComponent,
      ),
    title: 'Verificar Autenticidade',
  },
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
        (m) => m.PortalChangePasswordComponent,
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
          import('./features/portal/home/portal-home.component').then((m) => m.PortalHomeComponent),
        title: 'Portal do Inquilino · Início',
      },
      {
        path: 'invoices',
        loadComponent: () =>
          import('./features/portal/invoices/portal-invoices.component').then(
            (m) => m.PortalInvoicesComponent,
          ),
        title: 'Portal do Inquilino · Faturas',
      },
      {
        path: 'leases',
        loadComponent: () =>
          import('./features/portal/leases/portal-leases.component').then(
            (m) => m.PortalLeasesComponent,
          ),
        title: 'Portal do Inquilino · Contrato',
      },
      {
        path: 'signatures',
        loadComponent: () =>
          import('./features/portal/signatures/portal-signatures-list.component').then(
            (m) => m.PortalSignaturesListComponent,
          ),
        title: 'Portal do Inquilino · Assinaturas',
      },
      {
        path: 'signatures/:id',
        loadComponent: () =>
          import('./features/portal/signatures/portal-signature-detail.component').then(
            (m) => m.PortalSignatureDetailComponent,
          ),
        title: 'Portal do Inquilino · Assinatura de Documento',
      },
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/portal/maintenance/portal-maintenance.component').then(
            (m) => m.PortalMaintenanceComponent,
          ),
        title: 'Portal do Inquilino · Manutenção',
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
    loadComponent: () => import('./layout/app-shell.component').then((m) => m.AppShellComponent),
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
            (m) => m.PropertiesPageComponent,
          ),
        title: 'Empreendimentos',
        data: { sectionTitle: 'Empreendimentos' },
      },
      {
        path: 'tenants',
        loadComponent: () =>
          import('./features/tenants/tenants-page.component').then((m) => m.TenantsPageComponent),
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
        path: 'signatures',
        loadComponent: () =>
          import('./features/signatures/signatures-list-page.component').then(
            (m) => m.SignaturesListPageComponent,
          ),
        title: 'Assinaturas Eletrônicas',
        data: { sectionTitle: 'Assinaturas' },
      },
      {
        path: 'signatures/:id',
        loadComponent: () =>
          import('./features/signatures/signature-detail-page.component').then(
            (m) => m.SignatureDetailPageComponent,
          ),
        title: 'Detalhes da Assinatura',
        data: { sectionTitle: 'Assinaturas' },
      },
      {
        path: 'billing/invoices',
        loadComponent: () =>
          import('./features/billing/invoices/invoices-page.component').then(
            (m) => m.InvoicesPageComponent,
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
            (m) => m.ExpensesPageComponent,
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
        path: 'reports',
        canActivate: [roleGuard(['ADMIN', 'MANAGER', 'VIEWER'])],
        loadComponent: () =>
          import('./features/reports/reports-shell.component').then((m) => m.ReportsShellComponent),
        data: { sectionTitle: 'Inteligência Financeira' },
        children: [
          {
            path: '',
            pathMatch: 'full',
            redirectTo: 'cashflow',
          },
          {
            path: 'cashflow',
            loadComponent: () =>
              import('./features/reports/cashflow-report.component').then(
                (m) => m.CashflowReportComponent,
              ),
            title: 'Fluxo de Caixa',
            data: { sectionTitle: 'Inteligência Financeira · Fluxo de Caixa' },
          },
          {
            path: 'projections',
            loadComponent: () =>
              import('./features/reports/cashflow-projection-report.component').then(
                (m) => m.CashflowProjectionReportComponent,
              ),
            title: 'Projeções (12 meses)',
            data: { sectionTitle: 'Inteligência Financeira · Projeções (12 meses)' },
          },
          {
            path: 'profitability',
            loadComponent: () =>
              import('./features/reports/profitability-report.component').then(
                (m) => m.ProfitabilityReportComponent,
              ),
            title: 'Rentabilidade & ROI',
            data: { sectionTitle: 'Inteligência Financeira · Rentabilidade & ROI' },
          },
          {
            path: 'delinquency',
            loadComponent: () =>
              import('./features/reports/delinquency-report.component').then(
                (m) => m.DelinquencyReportComponent,
              ),
            title: 'Inadimplência',
            data: { sectionTitle: 'Inteligência Financeira · Inadimplência' },
          },
          {
            path: 'financial-statement',
            loadComponent: () =>
              import('./features/reports/financial-statement.component').then(
                (m) => m.FinancialStatementComponent,
              ),
            title: 'Demonstrativo Financeiro',
            data: { sectionTitle: 'Inteligência Financeira · Demonstrativo Financeiro' },
          },
          {
            path: 'tax-summary',
            loadComponent: () =>
              import('./features/reports/tax-summary.component').then((m) => m.TaxSummaryComponent),
            title: 'IRPF / Carnê-Leão',
            data: { sectionTitle: 'Inteligência Financeira · IRPF / Carnê-Leão' },
          },
          {
            path: 'economic-indices',
            loadComponent: () =>
              import('./features/reports/economic-indices.component').then(
                (m) => m.EconomicIndicesComponent,
              ),
            title: 'Índices Econômicos (BCB)',
            data: { sectionTitle: 'Inteligência Financeira · Índices Econômicos' },
          },
        ],
      },
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/maintenance/maintenance-page.component').then(
            (m) => m.MaintenancePageComponent,
          ),
        title: 'Manutenção',
        data: { sectionTitle: 'Manutenção' },
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./features/notifications/notifications-history-page.component').then(
            (m) => m.NotificationsHistoryPageComponent,
          ),
        title: 'Notificações',
        data: { sectionTitle: 'Notificações' },
      },
      {
        path: 'settings',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () =>
          import('./features/settings/settings-shell.component').then(
            (m) => m.SettingsShellComponent,
          ),
        data: { sectionTitle: 'Configurações' },
        children: [
          {
            path: '',
            pathMatch: 'full',
            redirectTo: 'plan',
          },
          {
            path: 'plan',
            loadComponent: () =>
              import('./features/settings/plan-settings.component').then(
                (m) => m.PlanSettingsComponent,
              ),
            title: 'Plano e Assinatura',
            data: { sectionTitle: 'Configurações · Plano e Assinatura' },
          },
          {
            path: 'company',
            loadComponent: () =>
              import('./features/settings/company-settings.component').then(
                (m) => m.CompanySettingsComponent,
              ),
            title: 'Empresa e Marca',
            data: { sectionTitle: 'Configurações · Empresa' },
          },
          {
            path: 'team',
            loadComponent: () =>
              import('./features/settings/team-settings.component').then(
                (m) => m.TeamSettingsComponent,
              ),
            title: 'Equipe e Permissões',
            data: { sectionTitle: 'Configurações · Equipe' },
          },
          {
            path: 'payments',
            loadComponent: () =>
              import('./features/settings/payment-gateway-settings.component').then(
                (m) => m.PaymentGatewaySettingsComponent,
              ),
            title: 'Gateway de Pagamentos',
            data: { sectionTitle: 'Configurações · Gateway de Pagamentos' },
          },
          {
            path: 'payments/mercadopago/callback',
            loadComponent: () =>
              import('./features/settings/mercadopago-callback.component').then(
                (m) => m.MercadoPagoCallbackComponent,
              ),
            title: 'Conectar Mercado Pago',
            data: { sectionTitle: 'Configurações · Gateway de Pagamentos' },
          },
          {
            path: 'payment-gateway/mercadopago/callback',
            loadComponent: () =>
              import('./features/settings/mercadopago-callback.component').then(
                (m) => m.MercadoPagoCallbackComponent,
              ),
            title: 'Conectar Mercado Pago',
            data: { sectionTitle: 'Configurações · Gateway de Pagamentos' },
          },
          {
            path: 'payment-gateway',
            pathMatch: 'full',
            redirectTo: 'payments',
          },
          {
            path: 'notifications',
            loadComponent: () =>
              import('./features/settings/notification-settings.component').then(
                (m) => m.NotificationSettingsComponent,
              ),
            title: 'Notificações (WhatsApp)',
            data: { sectionTitle: 'Configurações · Notificações (WhatsApp)' },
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
