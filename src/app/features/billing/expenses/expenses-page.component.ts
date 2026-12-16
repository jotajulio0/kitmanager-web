import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import {
  ExpenseCategory,
  ExpenseResponse,
  PropertyResponse,
  UnitResponse,
} from '../../../core/api/api-types';
import { formatIsoDateOnly } from '../../../core/utils/download.util';
import { KmEmptyStateComponent } from '../../../shared/components/empty-state/km-empty-state.component';
import { KmPageHeaderComponent } from '../../../shared/components/page-header/km-page-header.component';
import { KmStatusPillComponent } from '../../../shared/components/status-pill/km-status-pill.component';
import { HasRoleDirective } from '../../../shared/directives/has-role.directive';
import { CentsToBrlPipe } from '../../../shared/pipes/cents-to-brl.pipe';
import { PropertiesService } from '../../properties/properties.service';
import { ExpenseFormDialogComponent } from './expense-form-dialog.component';
import { ExpensesService, expenseCategoryLabel } from './expenses.service';

interface ExpenseRowView {
  expense: ExpenseResponse;
  propertyName: string;
  unitLabel: string | null;
}

@Component({
  selector: 'km-expenses-page',
  imports: [
    DatePipe,
    FormsModule,
    ButtonModule,
    DatePickerModule,
    SelectModule,
    SkeletonModule,
    TableModule,
    HasRoleDirective,
    CentsToBrlPipe,
    KmPageHeaderComponent,
    KmEmptyStateComponent,
    KmStatusPillComponent,
    ExpenseFormDialogComponent,
  ],
  templateUrl: './expenses-page.component.html',
  styleUrl: './expenses-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpensesPageComponent implements OnInit {
  private readonly expensesService = inject(ExpensesService);
  private readonly propertiesService = inject(PropertiesService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);

  protected readonly loading = signal(true);
  protected readonly expenses = signal<readonly ExpenseResponse[]>([]);
  protected readonly properties = signal<readonly PropertyResponse[]>([]);
  protected readonly units = signal<readonly UnitResponse[]>([]);

  // Filters
  protected readonly categoryFilter = signal<ExpenseCategory | null>(null);
  protected readonly propertyFilter = signal<string | null>(null);
  protected readonly fromDate = signal<Date | null>(null);
  protected readonly toDate = signal<Date | null>(null);

  // Dialog
  protected readonly dialogVisible = signal(false);
  protected readonly editingExpense = signal<ExpenseResponse | null>(null);

  protected readonly expenseCategoryLabel = expenseCategoryLabel;

  protected readonly categoryOptions: { label: string; value: ExpenseCategory }[] = [
    { label: 'Manutenção', value: 'MAINTENANCE' },
    { label: 'IPTU / Impostos', value: 'TAX_IPTU' },
    { label: 'Água / Energia / Gás', value: 'UTILITY' },
    { label: 'Reforma', value: 'RENOVATION' },
    { label: 'Outros', value: 'OTHER' },
  ];

  protected readonly propertyFilterOptions = computed(() =>
    this.properties().map((p) => ({ label: p.name, value: p.id }))
  );

  protected readonly rows = computed<ExpenseRowView[]>(() => {
    const propMap = new Map(this.properties().map((p) => [p.id, p]));
    const unitMap = new Map(this.units().map((u) => [u.id, u]));

    return this.expenses()
      .map((expense) => ({
        expense,
        propertyName: propMap.get(expense.property_id)?.name ?? 'Empreendimento',
        unitLabel: expense.unit_id ? (unitMap.get(expense.unit_id)?.identifier ?? null) : null,
      }))
      .sort((a, b) => b.expense.expense_date.localeCompare(a.expense.expense_date));
  });

  protected readonly totalFilteredCents = computed(() =>
    this.expenses().reduce((sum, item) => sum + item.amount_cents, 0)
  );

  ngOnInit(): void {
    this.loadInitialData();
  }

  protected loadInitialData(): void {
    this.loading.set(true);
    forkJoin({
      expenses: this.expensesService.listExpenses(this.buildFilters()),
      properties: this.propertiesService
        .listProperties(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
      units: this.propertiesService
        .listAllUnits(100, 0)
        .pipe(catchError(() => of({ data: [], limit: 100, offset: 0 }))),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ expenses, properties, units }) => {
          this.expenses.set(expenses.data);
          this.properties.set(properties.data);
          this.units.set(units.data);
        },
      });
  }

  protected reloadExpenses(): void {
    this.loading.set(true);
    this.expensesService
      .listExpenses(this.buildFilters())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (res) => this.expenses.set(res.data),
      });
  }

  protected clearFilters(): void {
    this.categoryFilter.set(null);
    this.propertyFilter.set(null);
    this.fromDate.set(null);
    this.toDate.set(null);
    this.reloadExpenses();
  }

  protected openCreateDialog(): void {
    this.editingExpense.set(null);
    this.dialogVisible.set(true);
  }

  protected openEditDialog(expense: ExpenseResponse): void {
    this.editingExpense.set(expense);
    this.dialogVisible.set(true);
  }

  protected confirmDelete(expense: ExpenseResponse): void {
    this.confirmationService.confirm({
      header: 'Excluir despesa',
      message: `Deseja excluir a despesa "${expense.description}"?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Excluir',
      rejectLabel: 'Cancelar',
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => {
        this.expensesService.deleteExpense(expense.id).subscribe({
          next: () => {
            this.messageService.add({
              severity: 'success',
              summary: 'Despesa excluída',
              detail: `${expense.description} removida.`,
            });
            this.expenses.update((list) => list.filter((e) => e.id !== expense.id));
          },
        });
      },
    });
  }

  private buildFilters() {
    const from = this.fromDate();
    const to = this.toDate();
    return {
      propertyId: this.propertyFilter(),
      category: this.categoryFilter(),
      from: from ? formatIsoDateOnly(from) : null,
      to: to ? formatIsoDateOnly(to) : null,
      limit: 100,
      offset: 0,
    };
  }
}
