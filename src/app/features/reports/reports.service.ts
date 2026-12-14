import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import {
  CashflowProjectionResponse,
  CashflowReportResponse,
  DelinquencyReportResponse,
  ExpenseCategory,
  FinancialStatementResponse,
  ProfitabilityReportResponse,
  TaxSummaryResponse,
} from '../../core/api/api-types';
import { SKIP_ERROR_TOAST } from '../../core/api/http-context.tokens';
import { expenseCategoryLabel } from '../billing/expenses/expenses.service';

const STATEMENT_EXTRA_CATEGORY_LABELS: Readonly<Record<string, string>> = {
  RENT: 'Aluguel',
  INVOICE: 'Recebimento de fatura',
  INVOICE_PAYMENT: 'Recebimento de fatura',
  CONDO: 'Condomínio',
  IPTU: 'IPTU',
  WATER: 'Água',
  ELECTRICITY: 'Energia',
  GAS: 'Gás',
  FINE: 'Multa',
  INTEREST: 'Juros',
  DISCOUNT: 'Desconto',
  DEPOSIT: 'Caução',
  EXTRA: 'Avulso',
};

const PAYMENT_METHOD_LABELS: Readonly<Record<string, string>> = {
  PIX: 'Pix',
  BOLETO: 'Boleto',
  TRANSFER: 'Transferência',
  BANK_TRANSFER: 'Transferência',
  CASH: 'Dinheiro',
  CREDIT_CARD: 'Cartão de Crédito',
  DEBIT_CARD: 'Cartão de Débito',
  CHECK: 'Cheque',
  OTHER: 'Outro',
};

export function reportCategoryLabel(category: string | null | undefined): string {
  if (!category) {
    return 'Outros';
  }
  const normalized = category.trim().toUpperCase();
  if (STATEMENT_EXTRA_CATEGORY_LABELS[normalized]) {
    return STATEMENT_EXTRA_CATEGORY_LABELS[normalized];
  }
  const expenseMapped = expenseCategoryLabel(normalized as ExpenseCategory);
  if (expenseMapped !== normalized) {
    return expenseMapped;
  }
  return category;
}

export function reportPaymentMethodLabel(method: string | null | undefined): string {
  if (!method) {
    return '—';
  }
  const normalized = method.trim().toUpperCase();
  return PAYMENT_METHOD_LABELS[normalized] ?? method;
}

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly api = inject(ApiClientService);

  getCashflow(
    from: string,
    to: string,
    propertyId?: string | null,
  ): Observable<CashflowReportResponse> {
    const params: Record<string, string> = { from, to };
    if (propertyId) {
      params['property_id'] = propertyId;
    }
    return this.api.get<CashflowReportResponse>('/reports/cashflow', {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getCashflowProjection(
    months: number,
    includeEstimatedExpenses: boolean,
    propertyId?: string | null,
  ): Observable<CashflowProjectionResponse> {
    const params: Record<string, string | number | boolean> = {
      months,
      include_estimated_expenses: includeEstimatedExpenses,
      format: 'json',
    };
    if (propertyId) {
      params['property_id'] = propertyId;
    }
    return this.api.get<CashflowProjectionResponse>('/reports/cashflow-projection', {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  downloadCashflowProjectionCsv(
    months: number,
    includeEstimatedExpenses: boolean,
    propertyId?: string | null,
  ): Observable<Blob> {
    const params: Record<string, string | number | boolean> = {
      months,
      include_estimated_expenses: includeEstimatedExpenses,
      format: 'csv',
    };
    if (propertyId) {
      params['property_id'] = propertyId;
    }
    return this.api.getBlob('/reports/cashflow-projection', { params });
  }

  getProfitability(
    from: string,
    to: string,
    propertyId?: string | null,
  ): Observable<ProfitabilityReportResponse> {
    const params: Record<string, string> = { from, to };
    if (propertyId) {
      params['property_id'] = propertyId;
    }
    return this.api.get<ProfitabilityReportResponse>('/reports/profitability', {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getDelinquency(propertyId?: string | null): Observable<DelinquencyReportResponse> {
    const params: Record<string, string> = {};
    if (propertyId) {
      params['property_id'] = propertyId;
    }
    return this.api.get<DelinquencyReportResponse>('/reports/delinquency', {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getFinancialStatement(
    from: string,
    to: string,
    propertyId?: string | null,
  ): Observable<FinancialStatementResponse> {
    const params: Record<string, string> = { from, to, format: 'json' };
    if (propertyId) {
      params['property_id'] = propertyId;
    }
    return this.api.get<FinancialStatementResponse>('/reports/financial-statement', {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  downloadFinancialStatement(
    from: string,
    to: string,
    format: 'pdf' | 'csv',
    propertyId?: string | null,
  ): Observable<Blob> {
    const params: Record<string, string> = { from, to, format };
    if (propertyId) {
      params['property_id'] = propertyId;
    }
    return this.api.getBlob('/reports/financial-statement', {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  getTaxSummary(year: number): Observable<TaxSummaryResponse> {
    return this.api.get<TaxSummaryResponse>('/reports/tax-summary', {
      params: { year, format: 'json' },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  downloadTaxSummary(year: number, format: 'pdf' | 'csv'): Observable<Blob> {
    return this.api.getBlob('/reports/tax-summary', {
      params: { year, format },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
