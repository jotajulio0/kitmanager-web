import { components } from './schema';

export type ApiSchemas = components['schemas'];

export type ProblemDetail = ApiSchemas['ProblemDetail'];
export type FieldError = ApiSchemas['FieldError'];

export type UserRole = ApiSchemas['UserRole'];
export type DocumentType = ApiSchemas['DocumentType'];
export type UnitStatus = ApiSchemas['UnitStatus'];
export type AttachmentCategory = ApiSchemas['AttachmentCategory'];
export type LeaseStatus = ApiSchemas['LeaseStatus'];
export type InvoiceStatus = ApiSchemas['InvoiceStatus'];
export type TicketPriority = ApiSchemas['TicketPriority'];
export type TicketStatus = ApiSchemas['TicketStatus'];
export type ChargeStatus = ApiSchemas['ChargeStatus'];

export type LoginRequest = ApiSchemas['LoginRequest'];
export type RegisterRequest = ApiSchemas['RegisterRequest'];
export type AuthResponse = ApiSchemas['AuthResponse'];
export type UserSummary = ApiSchemas['UserSummary'];
export type OrganizationSummary = ApiSchemas['OrganizationSummary'];

export type DashboardSummaryResponse = ApiSchemas['DashboardSummaryResponse'];
export type UnitMetrics = ApiSchemas['UnitMetrics'];
export type FinancialSummary = ApiSchemas['FinancialSummary'];
export type DashboardAlerts = ApiSchemas['DashboardAlerts'];
export type LeaseAlert = ApiSchemas['LeaseAlert'];
export type InvoiceAlert = ApiSchemas['InvoiceAlert'];

export type PropertyRequest = ApiSchemas['PropertyRequest'];
export type PropertyResponse = ApiSchemas['PropertyResponse'];
export type ListPropertiesResponse = ApiSchemas['ListPropertiesResponse'];

export type CreateUnitRequest = ApiSchemas['CreateUnitRequest'];
export type UpdateUnitRequest = CreateUnitRequest & { status: UnitStatus };
export type UnitResponse = ApiSchemas['UnitResponse'];
export type ListUnitsResponse = ApiSchemas['ListUnitsResponse'];

export type AttachmentResponse = ApiSchemas['AttachmentResponse'];
export type ListAttachmentsResponse = ApiSchemas['ListAttachmentsResponse'];
export type PresignedURLResponse = ApiSchemas['PresignedURLResponse'];

export type TenantRequest = ApiSchemas['TenantRequest'];
export type TenantResponse = ApiSchemas['TenantResponse'];
export type ListTenantsResponse = ApiSchemas['ListTenantsResponse'];
export type TenantLeaseSummary = ApiSchemas['TenantLeaseSummary'];
export type PunctualityMetrics = ApiSchemas['PunctualityMetrics'];
export type TenantHistoryResponse = ApiSchemas['TenantHistoryResponse'];

export type InvoiceResponse = ApiSchemas['InvoiceResponse'];
export type ListInvoicesResponse = ApiSchemas['ListInvoicesResponse'];
export type ExpenseResponse = ApiSchemas['ExpenseResponse'];
export type ListExpensesResponse = ApiSchemas['ListExpensesResponse'];
