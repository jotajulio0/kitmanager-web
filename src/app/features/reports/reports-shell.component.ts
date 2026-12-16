import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { SelectModule } from 'primeng/select';
import { TabsModule } from 'primeng/tabs';
import { filter, map, startWith } from 'rxjs';
import { KmPageHeaderComponent } from '../../shared/components/page-header/km-page-header.component';
import { ReportsFilterStore } from './reports-filter.store';

export type ReportsTabValue =
  | 'cashflow'
  | 'projections'
  | 'profitability'
  | 'delinquency'
  | 'financial-statement'
  | 'tax-summary'
  | 'economic-indices';

const VALID_TABS: readonly ReportsTabValue[] = [
  'cashflow',
  'projections',
  'profitability',
  'delinquency',
  'financial-statement',
  'tax-summary',
  'economic-indices',
];

function resolveReportsTab(url: string): ReportsTabValue {
  const clean = url.split(/[?#]/)[0] ?? '';
  if (clean.includes('/reports/projections')) {
    return 'projections';
  }
  if (clean.includes('/reports/profitability')) {
    return 'profitability';
  }
  if (clean.includes('/reports/delinquency')) {
    return 'delinquency';
  }
  if (clean.includes('/reports/financial-statement')) {
    return 'financial-statement';
  }
  if (clean.includes('/reports/tax-summary')) {
    return 'tax-summary';
  }
  if (clean.includes('/reports/economic-indices')) {
    return 'economic-indices';
  }
  return 'cashflow';
}

@Component({
  selector: 'km-reports-shell',
  imports: [FormsModule, RouterOutlet, SelectModule, TabsModule, KmPageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-reports-tabs {
      margin-bottom: 0.25rem;
    }
    .km-tab-label {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      white-space: nowrap;
    }
    .km-property-filter {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 240px;
    }
    .km-property-filter__label {
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--km-text-secondary);
      white-space: nowrap;
    }
    @media (max-width: 767px) {
      .km-property-filter {
        width: 100%;
      }
    }
  `,
  template: `
    <div class="km-page">
      <km-page-header
        title="Inteligência Financeira"
        subtitle="Acompanhe fluxo de caixa, rentabilidade (ROI), inadimplência, demonstrativo financeiro, IRPF / Carnê-Leão e índices oficiais do Banco Central."
      >
        @if (showPropertyFilter()) {
          <div class="km-property-filter">
            <label class="km-property-filter__label" for="reports-property-select">Empreendimento</label>
            <p-select
              inputId="reports-property-select"
              [ngModel]="filterStore.selectedPropertyId()"
              (ngModelChange)="filterStore.setSelectedPropertyId($event)"
              [options]="filterStore.propertyOptions()"
              optionLabel="label"
              optionValue="value"
              placeholder="Todos os empreendimentos"
              [loading]="filterStore.loadingProperties()"
              [fluid]="true"
              appendTo="body"
            />
          </div>
        }
      </km-page-header>

      <p-tabs
        [value]="activeTab()"
        (valueChange)="onTabChange($event)"
        [scrollable]="true"
        styleClass="km-reports-tabs"
      >
        <p-tablist>
          <p-tab value="cashflow">
            <span class="km-tab-label">
              <i class="pi pi-chart-bar" aria-hidden="true"></i>
              Fluxo de Caixa
            </span>
          </p-tab>
          <p-tab value="projections">
            <span class="km-tab-label">
              <i class="pi pi-sparkles" aria-hidden="true"></i>
              Projeções (12m)
            </span>
          </p-tab>
          <p-tab value="profitability">
            <span class="km-tab-label">
              <i class="pi pi-percentage" aria-hidden="true"></i>
              Rentabilidade &amp; ROI
            </span>
          </p-tab>
          <p-tab value="delinquency">
            <span class="km-tab-label">
              <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
              Inadimplência
            </span>
          </p-tab>
          <p-tab value="financial-statement">
            <span class="km-tab-label">
              <i class="pi pi-book" aria-hidden="true"></i>
              Demonstrativo Financeiro
            </span>
          </p-tab>
          <p-tab value="tax-summary">
            <span class="km-tab-label">
              <i class="pi pi-file-check" aria-hidden="true"></i>
              IRPF / Carnê-Leão
            </span>
          </p-tab>
          <p-tab value="economic-indices">
            <span class="km-tab-label">
              <i class="pi pi-chart-line" aria-hidden="true"></i>
              Índices Econômicos (BCB)
            </span>
          </p-tab>
        </p-tablist>
      </p-tabs>

      <router-outlet />
    </div>
  `,
})
export class ReportsShellComponent implements OnInit {
  private readonly router = inject(Router);
  protected readonly filterStore = inject(ReportsFilterStore);

  protected readonly activeTab = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      startWith(null),
      map((): ReportsTabValue => resolveReportsTab(this.router.url)),
    ),
    {
      initialValue: resolveReportsTab(this.router.url),
    },
  );

  protected readonly showPropertyFilter = computed(() => {
    const tab = this.activeTab();
    return (
      tab === 'cashflow' ||
      tab === 'projections' ||
      tab === 'profitability' ||
      tab === 'delinquency' ||
      tab === 'financial-statement'
    );
  });

  ngOnInit(): void {
    this.filterStore.ensurePropertiesLoaded();
  }

  protected onTabChange(nextValue: string | number | undefined): void {
    if (typeof nextValue === 'string' && VALID_TABS.includes(nextValue as ReportsTabValue)) {
      void this.router.navigate(['/reports', nextValue]);
    }
  }
}
