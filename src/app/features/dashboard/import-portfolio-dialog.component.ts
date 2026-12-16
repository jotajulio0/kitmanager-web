import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TableModule } from 'primeng/table';
import { finalize } from 'rxjs';
import { PortfolioImportReport } from '../../core/api/api-types';
import { ParsedProblemDetail, parseProblemDetail } from '../../core/api/problem-detail.util';
import { SubscriptionStore } from '../../core/subscription/subscription.store';
import { triggerBlobDownload } from '../../core/utils/download.util';
import { KmStatusPillComponent } from '../../shared/components/status-pill/km-status-pill.component';
import { DashboardService } from './dashboard.service';

const MAX_CSV_BYTES = 2 * 1024 * 1024;

const SAMPLE_CSV =
  '\uFEFFempreendimento;cep;logradouro;numero;bairro;cidade;uf;unidade;area_m2;aluguel_reais;condominio_reais;iptu_reais;inquilino_nome;inquilino_cpf_cnpj;inquilino_telefone;inquilino_email;contrato_inicio;contrato_fim;dia_vencimento;indice_reajuste\n' +
  'Residencial Sol;01001000;Rua das Flores;120;Centro;Sao Paulo;SP;Kit 01;28,50;1250,00;150,00;50,00;Maria da Silva;52998224725;11988887777;maria@exemplo.com;2026-01-01;2027-01-01;10;IPCA\n' +
  'Residencial Sol;01001000;Rua das Flores;120;Centro;Sao Paulo;SP;Kit 02;30,00;1350,00;150,00;50,00;;;;;;;;\n';

@Component({
  selector: 'km-import-portfolio-dialog',
  imports: [ButtonModule, DialogModule, TableModule, KmStatusPillComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .km-import-stack {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .km-import-box {
      padding: 1.15rem;
      border: 1px dashed var(--km-border-subtle);
      border-radius: var(--km-radius-md);
      background: var(--km-bg-subtle);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }

    .km-import-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
      gap: 0.65rem;
    }

    .km-import-stat {
      padding: 0.7rem 0.85rem;
      border-radius: var(--km-radius-md);
      border: 1px solid var(--km-border-subtle);
      background: var(--km-bg-surface);
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }

    .km-import-stat__label {
      font-size: 0.74rem;
      color: var(--km-text-muted);
    }

    .km-import-stat__value {
      font-size: 1.15rem;
      font-weight: 700;
      color: var(--km-text-primary);
    }

    .km-inline-error {
      padding: 0.75rem 0.9rem;
      border-radius: var(--km-radius-md);
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #991b1b;
      font-size: 0.84rem;
    }

    .km-dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.65rem;
      margin-top: 0.25rem;
    }
  `,
  template: `
    <p-dialog
      [visible]="visible()"
      (visibleChange)="onVisibleChange($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      header="Importar Carteira via CSV"
      [style]="{ width: '680px', maxWidth: '95vw' }"
    >
      <div class="km-import-stack">
        <p class="km-page-subtitle" style="margin: 0">
          Migre seus empreendimentos, unidades, inquilinos e contratos ativos de uma só vez (até 500 linhas por arquivo, máximo 2 MB).
          Primeiro validamos a planilha em modo simulação (dry-run) antes de gravar.
        </p>

        <div class="km-import-box">
          <div>
            <strong>1. Baixe a planilha modelo</strong>
            <div style="font-size: 0.8rem; color: var(--km-text-secondary)">
              Compatível com Excel (separado por ponto e vírgula, UTF-8).
            </div>
          </div>
          <p-button
            type="button"
            severity="secondary"
            [outlined]="true"
            size="small"
            icon="pi pi-download"
            label="Baixar modelo .CSV"
            (onClick)="downloadTemplate()"
          />
        </div>

        <div class="km-import-box">
          <div>
            <strong>2. Selecione sua planilha preenchida</strong>
            <div style="font-size: 0.8rem; color: var(--km-text-secondary)">
              {{ selectedFile()?.name ?? 'Nenhum arquivo selecionado' }}
            </div>
          </div>
          <input
            #fileInput
            type="file"
            accept=".csv,text/csv"
            style="display: none"
            (change)="onFileSelected($event, fileInput)"
          />
          <p-button
            type="button"
            severity="secondary"
            size="small"
            icon="pi pi-file-import"
            label="Selecionar CSV"
            [disabled]="running()"
            (onClick)="fileInput.click()"
          />
        </div>

        @if (serverError(); as err) {
          <div class="km-inline-error" role="alert">
            <strong>{{ err.title }}</strong> — {{ err.detail }}
          </div>
        }

        @if (report(); as rep) {
          <div style="display: flex; align-items: center; gap: 0.5rem">
            <km-status-pill
              [label]="rep.dry_run ? 'Prévia validada (nenhum dado gravado)' : 'Importação concluída'"
              [tone]="rep.errors.length === 0 ? 'success' : 'warning'"
            />
          </div>

          <div class="km-import-stats">
            <div class="km-import-stat">
              <span class="km-import-stat__label">Linhas lidas</span>
              <span class="km-import-stat__value km-numeric">{{ rep.total_rows }}</span>
            </div>
            <div class="km-import-stat">
              <span class="km-import-stat__label">{{ rep.dry_run ? 'Válidas' : 'Processadas' }}</span>
              <span class="km-import-stat__value km-numeric">{{ rep.processed_rows }}</span>
            </div>
            @if (!rep.dry_run) {
              <div class="km-import-stat">
                <span class="km-import-stat__label">Empreendimentos</span>
                <span class="km-import-stat__value km-numeric">{{ rep.created_properties }}</span>
              </div>
              <div class="km-import-stat">
                <span class="km-import-stat__label">Unidades</span>
                <span class="km-import-stat__value km-numeric">{{ rep.created_units }}</span>
              </div>
              <div class="km-import-stat">
                <span class="km-import-stat__label">Contratos</span>
                <span class="km-import-stat__value km-numeric">{{ rep.created_leases }}</span>
              </div>
            }
          </div>

          @if (rep.errors.length > 0) {
            <p-table [value]="rep.errors" [scrollable]="true" scrollHeight="180px">
              <ng-template #header>
                <tr>
                  <th style="width: 70px">Linha</th>
                  <th style="width: 150px">Campo</th>
                  <th>Problema encontrado</th>
                </tr>
              </ng-template>
              <ng-template #body let-rowErr>
                <tr>
                  <td class="km-numeric">{{ rowErr.row }}</td>
                  <td>{{ rowErr.field || '—' }}</td>
                  <td>{{ rowErr.message }}</td>
                </tr>
              </ng-template>
            </p-table>
          }
        }

        <div class="km-dialog-actions">
          <p-button
            type="button"
            severity="secondary"
            [text]="true"
            label="Fechar"
            [disabled]="running()"
            (onClick)="onVisibleChange(false)"
          />
          <p-button
            type="button"
            severity="secondary"
            [outlined]="true"
            icon="pi pi-check-square"
            label="Validar planilha"
            [loading]="running() && mode() === 'dry'"
            [disabled]="!selectedFile() || running()"
            (onClick)="runImport(true)"
          />
          <p-button
            type="button"
            icon="pi pi-cloud-upload"
            label="Importar agora"
            [loading]="running() && mode() === 'commit'"
            [disabled]="!selectedFile() || running()"
            (onClick)="runImport(false)"
          />
        </div>
      </div>
    </p-dialog>
  `,
})
export class ImportPortfolioDialogComponent {
  private readonly dashboardService = inject(DashboardService);
  private readonly subscriptionStore = inject(SubscriptionStore);
  private readonly messageService = inject(MessageService, { optional: true });

  readonly visible = input<boolean>(false);
  readonly visibleChange = output<boolean>();
  readonly imported = output<PortfolioImportReport>();

  protected readonly selectedFile = signal<File | null>(null);
  protected readonly running = signal(false);
  protected readonly mode = signal<'dry' | 'commit'>('dry');
  protected readonly report = signal<PortfolioImportReport | null>(null);
  protected readonly serverError = signal<ParsedProblemDetail | null>(null);

  protected onVisibleChange(next: boolean): void {
    this.visibleChange.emit(next);
    if (!next) {
      this.serverError.set(null);
    }
  }

  protected downloadTemplate(): void {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, 'modelo-carteira-kitmanager.csv');
  }

  protected onFileSelected(event: Event, inputEl: HTMLInputElement): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    inputEl.value = '';
    if (!file) {
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      this.serverError.set({
        status: 413,
        title: 'Arquivo muito grande',
        detail: 'O arquivo CSV deve ter no máximo 2 MB.',
        fieldErrors: [],
      });
      return;
    }
    this.selectedFile.set(file);
    this.report.set(null);
    this.serverError.set(null);
  }

  protected runImport(dryRun: boolean): void {
    const file = this.selectedFile();
    if (!file) {
      return;
    }
    this.mode.set(dryRun ? 'dry' : 'commit');
    this.running.set(true);
    this.serverError.set(null);

    this.dashboardService
      .importPortfolioCsv(file, dryRun)
      .pipe(finalize(() => this.running.set(false)))
      .subscribe({
        next: (rep) => {
          this.report.set(rep);
          if (!dryRun && rep.processed_rows > 0) {
            this.subscriptionStore.refresh(true).subscribe();
            this.imported.emit(rep);
            this.messageService?.add({
              severity: 'success',
              summary: 'Carteira importada',
              detail: `${rep.created_properties} empreendimento(s), ${rep.created_units} unidade(s) e ${rep.created_leases} contrato(s) criados.`,
            });
          }
        },
        error: (err: unknown) => {
          this.serverError.set(parseProblemDetail(err));
        },
      });
  }
}
