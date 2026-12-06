import { components } from './schema';

export type ApiSchemas = components['schemas'];

export type ProblemDetail = ApiSchemas['ProblemDetail'];
export type FieldError = ApiSchemas['FieldError'];

export type UserRole = ApiSchemas['UserRole'];
export type DocumentType = ApiSchemas['DocumentType'];
export type UnitStatus = ApiSchemas['UnitStatus'];
export type AttachmentCategory = ApiSchemas['AttachmentCategory'];
export type LeaseStatus = ApiSchemas['LeaseStatus'];
export type ReadjustmentIndex = ApiSchemas['ReadjustmentIndex'];
export type GuaranteeType = ApiSchemas['GuaranteeType'];
export type InvoiceStatus = ApiSchemas['InvoiceStatus'];
export type InvoiceItemType = ApiSchemas['InvoiceItemType'];
export type PaymentMethod = ApiSchemas['PaymentMethod'];
export type ExpenseCategory = ApiSchemas['ExpenseCategory'];
export type TicketPriority = ApiSchemas['TicketPriority'];
export type TicketStatus = ApiSchemas['TicketStatus'];
export type PaymentProvider = ApiSchemas['PaymentProvider'];
export type PaymentGatewayProvider = PaymentProvider;
export type PaymentEnvironment = ApiSchemas['PaymentEnvironment'];
export type PaymentGatewayEnvironment = PaymentEnvironment;
export type PaymentBillingType = ApiSchemas['PaymentBillingType'];
export type BillingType = PaymentBillingType;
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

export type CreateLeaseRequest = ApiSchemas['CreateLeaseRequest'];
export type CreateLeaseResponse = ApiSchemas['CreateLeaseResponse'];
export type TerminateLeaseRequest = ApiSchemas['TerminateLeaseRequest'];
export type TerminateLeaseResponse = ApiSchemas['TerminateLeaseResponse'];
export type LeaseResponse = ApiSchemas['LeaseResponse'];
export type ListLeasesResponse = ApiSchemas['ListLeasesResponse'];

export type AddInvoiceItemRequest = ApiSchemas['AddInvoiceItemRequest'];
export type PayInvoiceRequest = ApiSchemas['PayInvoiceRequest'];
export type InvoiceItemResponse = ApiSchemas['InvoiceItemResponse'];
export type InvoiceResponse = ApiSchemas['InvoiceResponse'];
export type ListInvoicesResponse = ApiSchemas['ListInvoicesResponse'];

export type CreateInvoiceChargeRequest = ApiSchemas['CreateInvoiceChargeRequest'];
export type InvoiceChargeResponse = ApiSchemas['InvoiceChargeResponse'];

export type ExpenseRequest = ApiSchemas['ExpenseRequest'];
export type ExpenseResponse = ApiSchemas['ExpenseResponse'];
export type ListExpensesResponse = ApiSchemas['ListExpensesResponse'];

export type CreateTicketRequest = ApiSchemas['CreateTicketRequest'];
export type UpdateTicketRequest = ApiSchemas['UpdateTicketRequest'];
export type CompleteTicketRequest = ApiSchemas['CompleteTicketRequest'];
export type TicketResponse = ApiSchemas['TicketResponse'];
export type TicketAttachmentResponse = ApiSchemas['TicketAttachmentResponse'];
export type ListTicketAttachmentsResponse = ApiSchemas['ListTicketAttachmentsResponse'];
export type ListTicketsResponse = ApiSchemas['ListTicketsResponse'];

export type CreateOrgUserRequest = ApiSchemas['CreateOrgUserRequest'];
export type OrgUserResponse = ApiSchemas['OrgUserResponse'];
export type ListUsersResponse = ApiSchemas['ListUsersResponse'];

export type UpsertPaymentGatewayConfigRequest = ApiSchemas['UpsertPaymentGatewayConfigRequest'];
export type PaymentGatewayConfigResponse = ApiSchemas['PaymentGatewayConfigResponse'];
export type RotateWebhookSecretResponse = ApiSchemas['RotateWebhookSecretResponse'];
export type MercadoPagoAuthorizeResponse = ApiSchemas['MercadoPagoAuthorizeResponse'];
export type MercadoPagoCallbackRequest = ApiSchemas['MercadoPagoCallbackRequest'];

export type CreatePortalAccessRequest = ApiSchemas['CreatePortalAccessRequest'];
export type UpdatePortalAccessRequest = ApiSchemas['UpdatePortalAccessRequest'];
export type PortalAccessResponse = ApiSchemas['PortalAccessResponse'];
export type PortalLoginRequest = ApiSchemas['PortalLoginRequest'];
export type PortalChangePasswordRequest = ApiSchemas['PortalChangePasswordRequest'];
export type PortalAccountSummary = ApiSchemas['PortalAccountSummary'];
export type PortalAuthResponse = ApiSchemas['PortalAuthResponse'];
export type PortalProfileResponse = ApiSchemas['PortalProfileResponse'];
export type UpdatePortalPreferencesRequest = ApiSchemas['UpdatePortalPreferencesRequest'];
export type PortalPreferencesResponse = ApiSchemas['PortalPreferencesResponse'];
export type PortalSummaryResponse = ApiSchemas['PortalSummaryResponse'];
export type PortalLeaseResponse = ApiSchemas['PortalLeaseResponse'];
export type ListPortalLeasesResponse = ApiSchemas['ListPortalLeasesResponse'];
export type PortalInvoiceItemResponse = ApiSchemas['PortalInvoiceItemResponse'];
export type PortalChargeDetail = ApiSchemas['PortalChargeDetail'];
export type PortalInvoiceResponse = ApiSchemas['PortalInvoiceResponse'];
export type ListPortalInvoicesResponse = ApiSchemas['ListPortalInvoicesResponse'];
export type CreatePortalChargeRequest = ApiSchemas['CreatePortalChargeRequest'];
export type CreatePortalTicketRequest = ApiSchemas['CreatePortalTicketRequest'];
export type PortalTicketResponse = ApiSchemas['PortalTicketResponse'];
export type ListPortalTicketsResponse = ApiSchemas['ListPortalTicketsResponse'];
export type PortalAttachmentResponse = ApiSchemas['PortalAttachmentResponse'];
export type ListPortalAttachmentsResponse = ApiSchemas['ListPortalAttachmentsResponse'];
export type PortalPresignedURLResponse = ApiSchemas['PortalPresignedURLResponse'];

export type NotificationChannel = ApiSchemas['NotificationChannel'];
export type NotificationEventType = ApiSchemas['NotificationEventType'];
export type NotificationRecipientType = ApiSchemas['NotificationRecipientType'];
export type NotificationDeliveryStatus = ApiSchemas['NotificationDeliveryStatus'];
export type UpsertNotificationConfigRequest = ApiSchemas['UpsertNotificationConfigRequest'];
export type NotificationConfigResponse = ApiSchemas['NotificationConfigResponse'];
export type SendTestNotificationResponse = ApiSchemas['SendTestNotificationResponse'];
export type NotificationDeliveryResponse = ApiSchemas['NotificationDeliveryResponse'];
export type ListNotificationDeliveriesResponse = ApiSchemas['ListNotificationDeliveriesResponse'];
