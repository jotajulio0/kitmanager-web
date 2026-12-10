import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChartData, ChartOptions } from 'chart.js';
import { ButtonModule } from 'primeng/button';
import { ChartModule } from 'primeng/chart';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';
import { CashflowProjectionResponse } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { triggerBlobDownload } from '../../core/utils/download.util';
import { formatCentsToBrl } from '../../core/utils/money.util';
import { KmEmptyStateComponent } from '../../shared/components/empty-state/km-empty-state.component';
import { KmKpiCardComponent } from '../../shared/components/kpi-card/km-kpi-card.component';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { CentsToBrlPipe } from '../../shared/pipes/cents-to-brl.pipe';
import { ReportsFilterStore } from './reports-filter.store';
import { ReportsService } from './reports.service';

@Component({
  selector: 'km-cashflow-projection-report',
  imports: [
    FormsModule,
    ButtonModule,
    ChartModule,
    SelectButtonModule,
    SkeletonModule,
    TableModule,
    ToggleSwitchModule,
    KmEmptyStateComponent,
    KmKpiCardComponent,
    KmStatusPillComponent,
    CentsToBrlPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-proj-stack {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .km-proj-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.85rem;
    }

    .km-proj-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem;
    }

    .km-proj-toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      font-size: 0.84rem;
      color: var(--km-text-secondary);
      cursor: pointer;
    }

    .km-chart-wrap {
      height: 300px;
      position: relative;
    }

    .km-col-right {
      text-align: right;
    }
  `,
  template: `
    <div class="km-proj-stack">
      <section class="km-card km-proj-toolbar">
        <div class="km-proj-controls">
          <p-selectbutton
            [ngModel]="months()"
            (ngModelChange)="months.set($event)"
            [options]="horizonOptions"
            optionLabel="label"
            optionValue="value"
            [allowEmpty]="false"
            aria-label="Horizonte de projeção"
          />

          <label class="km-proj-toggle" for="proj-est-exp">
            <p-toggleswitch
              inputId="proj-est-exp"
              [ngModel]="includeEstimatedExpenses()"
              (ngModelChange)="includeEstimatedExpenses.set($event)"
            />
            <span>Incluir despesas estimadas (média dos últimos 3 meses)</span>
          </label>
        </div>

        <p-button
          type="button"
          severity="secondary"
          [outlined]="true"
          icon="pi pi-download"
          label="Exportar CSV"
          [loading]="exporting()"
          (onClick)="exportCsv()"
        />
      </section>

      @if (loading()) {
        <div class="km-card">
          <p-skeleton width="35%" height="1.25rem" />
          <p-skeleton width="100%" height="16rem" styleClass="mt-3" />
        </div>
      } @else if (error(); as err) {
        <section class="km-card" role="alert">
          <h3 class="km-section-title" style="margin-top: 0">{{ err.title }}</h3>
          <p class="km-page-subtitle">{{ err.detail }}</p>
        </section>
      } @else if (data(); as proj) {
        <section class="km-kpi-grid">
          <km-kpi-card
            [label]="'Receita Projetada (' + proj.months + 'm)'"
            [value]="proj.totals.projected_revenue_cents | centsToBrl"
            icon="pi pi-chart-line"
            tone="success"
            subtitle="Inclui reajustes automáticos no mês de aniversário"
          />
          <km-kpi-card
            [label]="'Despesas Estimadas (' + proj.months + 'm)'"
            [value]="proj.totals.estimated_expenses_cents | centsToBrl"
            icon="pi pi-wallet"
            tone="warning"
            [subtitle]="
              proj.include_estimated_expenses
                ? 'Média mensal: ' + (proj.estimated_monthly_expense_cents | centsToBrl)
                : 'Despesas estimadas desativadas'
            "
          />
          <km-kpi-card
            [label]="'Saldo Líquido Projetado (' + proj.months + 'm)'"
            [value]="proj.totals.projected_net_cents | centsToBrl"
            icon="pi pi-sparkles"
            [tone]="proj.totals.projected_net_cents >= 0 ? 'info' : 'danger'"
            subtitle="Fluxo acumulado ao fim do período"
          />
        </section>

        @if (proj.series.length === 0) {
          <km-empty-state
            icon="pi pi-chart-line"
            title="Sem contratos ativos para projetar"
            description="Cadastre contratos ativos para visualizar a previsão de receita dos próximos meses."
          />
        } @else {
          <section class="km-card">
            <h3 class="km-section-title" style="margin: 0 0 1rem">
              Projeção Mensal de Receita e Caixa Acumulado
            </h3>
            <div class="km-chart-wrap">
              <p-chart type="bar" [data]="chartData()" [options]="chartOptions" height="290px" />
            </div>
          </section>

          <section class="km-card" style="padding: 0; overflow: hidden">
            <p-table [value]="proj.series" [rowHover]="true">
              <ng-template #header>
                <tr>
                  <th>Mês</th>
                  <th class="km-col-right">Contratos Ativos</th>
                  <th class="km-col-right">Receita Projetada</th>
                  <th class="km-col-right">Despesas Estimadas</th>
                  <th class="km-col-right">Saldo do Mês</th>
                  <th class="km-col-right">Caixa Acumulado</th>
                  <th class="km-col-right">Reajustes</th>
                </tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td class="km-numeric"><strong>{{ row.month }}</strong></td>
                  <td class="km-col-right km-numeric">{{ row.active_leases_count }}</td>
                  <td class="km-col-right km-numeric">{{ row.projected_revenue_cents | centsToBrl }}</td>
                  <td class="km-col-right km-numeric">{{ row.estimated_expenses_cents | centsToBrl }}</td>
                  <td class="km-col-right km-numeric"><strong>{{ row.projected_net_cents | centsToBrl }}</strong></td>
                  <td class="km-col-right km-numeric">{{ row.cumulative_net_cents | centsToBrl }}</td>
                  <td class="km-col-right">
                    @if (row.readjusted_leases_count > 0) {
                      <km-status-pill
                        [label]="row.readjusted_leases_count + ' reajuste(s)'"
                        tone="info"
                      />
                    } @else {
                      <span style="color: var(--km-text-muted)">—</span>
                    }
                  </td>
                </tr>
              </ng-template>
            </p-table>
          </section>
        }
      }
    </div>
  `,
})
export class CashflowProjectionReportComponent {
  private readonly reportsService = inject(ReportsService);
  private readonly filterStore = inject(ReportsFilterStore);

  protected readonly months = signal<number>(12);
  protected readonly includeEstimatedExpenses = signal<boolean>(true);
  protected readonly loading = signal<boolean>(true);
  protected readonly exporting = signal<boolean>(false);
  protected readonly error = signal<ParsedProblemDetail | null>(null);
  protected readonly data = signal<CashflowProjectionResponse | null>(null);

  protected readonly horizonOptions = [
    { label: 'Próximos 6 meses', value: 6 },
    { label: 'Próximos 12 meses', value: 12 },
  ];

  protected readonly chartOptions: ChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const val = Number(ctx.parsed.y ?? 0);
            return `${ctx.dataset.label}: ${formatCentsToBrl(Math.round(val * 100))}`;
          },
        },
      },
    },
    scales: {
      y: {
        ticks: {
          callback: (val) => `R$ ${val}`,
        },
      },
    },
  };

  protected readonly chartData = computed<ChartData>(() => {
    const series = this.data()?.series ?? [];
    return {
      labels: series.map((s) => s.month),
      datasets: [
        {
          type: 'bar',
          label: 'Receita Projetada',
          data: series.map((s) => s.projected_revenue_cents / 100),
          backgroundColor: 'rgba(16, 185, 129, 0.78)',
          borderRadius: 6,
        },
        {
          type: 'bar',
          label: 'Despesas Estimadas',
          data: series.map((s) => s.estimated_expenses_cents / 100),
          backgroundColor: 'rgba(245, 158, 11, 0.75)',
          borderRadius: 6,
        },
        {
          type: 'line',
          label: 'Saldo Projetado',
          data: series.map((s) => s.projected_net_cents / 100),
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.12)',
          tension: 0.28,
          fill: false,
        },
      ],
    };
  });

  constructor() {
    effect(() => {
      const m = this.months();
      const incExp = this.includeEstimatedExpenses();
      const propId = this.filterStore.selectedPropertyId();
      this.loadProjection(m, incExp, propId);
    });
  }

  private loadProjection(months: number, includeExpenses: boolean, propertyId: string | null): void {
    this.loading.set(true);
    this.error.set(null);
    this.reportsService
      .getCashflowProjection(months, includeExpenses, propertyId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => this.data.set(res),
        error: (err: unknown) => this.error.set(parseProblemDetail(err)),
      });
  }

  protected exportCsv(): void {
    this.exporting.set(true);
    this.reportsService
      .downloadCashflowProjectionCsv(
        this.months(),
        this.includeEstimatedExpenses(),
        this.filterStore.selectedPropertyId(),
      )
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (blob) => {
          triggerBlobDownload(blob, `projecao-caixa-${this.months()}m.csv`);
        },
      });
  }
}
