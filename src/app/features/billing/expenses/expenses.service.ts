import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import {
  ExpenseCategory,
  ExpenseRequest,
  ExpenseResponse,
  ListExpensesResponse,
} from '../../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../../core/api/http-context.tokens';

export interface ExpenseListFilters {
  propertyId?: string | null;
  category?: ExpenseCategory | null;
  from?: string | null;
  to?: string | null;
  limit?: number;
  offset?: number;
}

const EXPENSE_CATEGORY_LABELS: Readonly<Record<ExpenseCategory, string>> = {
  MAINTENANCE: 'Manutenção',
  TAX_IPTU: 'IPTU / Impostos',
  UTILITY: 'Água / Energia / Gás',
  RENOVATION: 'Reforma',
  OTHER: 'Outros',
};

export function expenseCategoryLabel(category: ExpenseCategory): string {
  return EXPENSE_CATEGORY_LABELS[category] ?? category;
}

@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly api = inject(ApiClientService);

  listExpenses(filters: ExpenseListFilters = {}): Observable<ListExpensesResponse> {
    const params: Record<string, string | number> = {
      limit: filters.limit ?? 100,
      offset: filters.offset ?? 0,
    };
    if (filters.propertyId) {
      params['property_id'] = filters.propertyId;
    }
    if (filters.category) {
      params['category'] = filters.category;
    }
    if (filters.from) {
      params['from'] = filters.from;
    }
    if (filters.to) {
      params['to'] = filters.to;
    }
    return this.api.get<ListExpensesResponse>('/expenses', { params });
  }

  createExpense(payload: ExpenseRequest): Observable<ExpenseResponse> {
    return this.api.post<ExpenseResponse>('/expenses', payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  updateExpense(id: string, payload: ExpenseRequest): Observable<ExpenseResponse> {
    return this.api.put<ExpenseResponse>(`/expenses/${id}`, payload, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  deleteExpense(id: string): Observable<void> {
    return this.api.delete<void>(`/expenses/${id}`);
  }
}
