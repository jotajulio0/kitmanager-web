import { components } from './schema';

export type ApiSchemas = components['schemas'];

export type ProblemDetail = ApiSchemas['ProblemDetail'];
export type FieldError = ApiSchemas['FieldError'];

export type UserRole = ApiSchemas['UserRole'];
export type DocumentType = ApiSchemas['DocumentType'];
export type UnitStatus = ApiSchemas['UnitStatus'];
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
