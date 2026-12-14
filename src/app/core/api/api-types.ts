import { components, paths } from './schema';

export type ApiSchemas = components['schemas'];
export type ApiPaths = paths;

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
export type InvoiceChargeKind = ApiSchemas['InvoiceChargeKind'];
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
export type OnboardingProgress = ApiSchemas['OnboardingProgress'];
export type UnitMetrics = ApiSchemas['UnitMetrics'];
export type FinancialSummary = ApiSchemas['FinancialSummary'];
export type DashboardAlerts = ApiSchemas['DashboardAlerts'];
export type LeaseAlert = ApiSchemas['LeaseAlert'];
export type InvoiceAlert = ApiSchemas['InvoiceAlert'];

export type PropertyRequest = Omit<ApiSchemas['PropertyRequest'], 'estimated_value_cents'> & {
  estimated_value_cents?: number;
};
export type PropertyResponse = Omit<ApiSchemas['PropertyResponse'], 'estimated_value_cents'> & {
  estimated_value_cents?: number;
};
export type ListPropertiesResponse = Omit<ApiSchemas['ListPropertiesResponse'], 'data'> & {
  data: PropertyResponse[];
};

export type CreateUnitRequest = Omit<ApiSchemas['CreateUnitRequest'], 'estimated_value_cents'> & {
  estimated_value_cents?: number;
};
export type UpdateUnitRequest = CreateUnitRequest & { status: UnitStatus };
export type UnitResponse = Omit<ApiSchemas['UnitResponse'], 'estimated_value_cents'> & {
  estimated_value_cents?: number;
};
export type ListUnitsResponse = Omit<ApiSchemas['ListUnitsResponse'], 'data'> & {
  data: UnitResponse[];
};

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

// Phase 5 Part 1: Economic Indices (BCB SGS)
export type EconomicIndexCode = ApiSchemas['ListEconomicIndicesResponse']['index_code'];
export type EconomicIndexPointResponse = ApiSchemas['EconomicIndexPointResponse'];
export type ListEconomicIndicesResponse = ApiSchemas['ListEconomicIndicesResponse'];
export type SyncSeriesResult = ApiSchemas['SyncSeriesResult'];
export type SyncIndicesReport = ApiSchemas['SyncIndicesReport'];

// Phase 5 Part 1: Lease Annual Readjustment
export type ReadjustmentMonthlyBreakdown = ApiSchemas['ReadjustmentMonthlyBreakdown'];
export type ReadjustmentPreviewResponse = ApiSchemas['ReadjustmentPreviewResponse'];
export type ReadjustLeaseRequest = Omit<ApiSchemas['ReadjustLeaseRequest'], 'notify_tenant'> & {
  notify_tenant?: boolean | null;
};
export type LeaseReadjustmentResponse = ApiSchemas['LeaseReadjustmentResponse'];
export type LeaseReadjustmentIndexCode = LeaseReadjustmentResponse['index_code'];
export type ListLeaseReadjustmentsResponse = ApiSchemas['ListLeaseReadjustmentsResponse'];

// Phase 5 Part 1: Financial Intelligence Reports
export type ReportExportFormat = 'json' | 'pdf' | 'csv';
export type CashflowMonth = ApiSchemas['CashflowMonth'];
export type CashflowTotals = ApiSchemas['CashflowTotals'];
export type CashflowReportResponse = ApiSchemas['CashflowReportResponse'];
export type UnitProfitability = ApiSchemas['UnitProfitability'];
export type PropertyProfitability = ApiSchemas['PropertyProfitability'];
export type ProfitabilityTotals = ApiSchemas['ProfitabilityTotals'];
export type ProfitabilityReportResponse = ApiSchemas['ProfitabilityReportResponse'];
export type DelinquencyBucket = ApiSchemas['DelinquencyBucket'];
export type DelinquencyBuckets = ApiSchemas['DelinquencyBuckets'];
export type DelinquencyInvoiceItem = ApiSchemas['DelinquencyInvoiceItem'];
export type DelinquencyAgingBucket = DelinquencyInvoiceItem['aging_bucket'];
export type DelinquencyReportResponse = ApiSchemas['DelinquencyReportResponse'];
export type StatementEntry = ApiSchemas['StatementEntry'];
export type StatementEntryType = StatementEntry['type'];
export type StatementTotals = ApiSchemas['StatementTotals'];
export type FinancialStatementResponse = ApiSchemas['FinancialStatementResponse'];
export type TaxSummaryMonth = ApiSchemas['TaxSummaryMonth'];
export type TaxReceiptItem = ApiSchemas['TaxReceiptItem'];
export type TaxSummaryTotals = ApiSchemas['TaxSummaryTotals'];
export type TaxSummaryResponse = ApiSchemas['TaxSummaryResponse'];

// Phase 5 Part 2: Native Advanced Electronic Signatures (17 OpenAPI schemas)
export type LandlordSignerInput = ApiSchemas['LandlordSignerInput'];
export type AdditionalSignerInput = ApiSchemas['AdditionalSignerInput'];
export type CreateSignatureEnvelopeRequest = ApiSchemas['CreateSignatureEnvelopeRequest'];
export type CancelSignatureEnvelopeRequest = ApiSchemas['CancelSignatureEnvelopeRequest'];
export type RequestSignatureOTPResponse = ApiSchemas['RequestSignatureOTPResponse'];
export type SignDocumentRequest = ApiSchemas['SignDocumentRequest'];
export type RegenerateSignerLinkResponse = ApiSchemas['RegenerateSignerLinkResponse'];
export type SignatureSignerResponse = ApiSchemas['SignatureSignerResponse'];
export type SignatureEventResponse = ApiSchemas['SignatureEventResponse'];
export type SignatureEnvelopeResponse = ApiSchemas['SignatureEnvelopeResponse'];
export type ListSignatureEnvelopesResponse = ApiSchemas['ListSignatureEnvelopesResponse'];
export type MaskedSignerSummary = ApiSchemas['MaskedSignerSummary'];
export type PortalSignatureEnvelopeResponse = ApiSchemas['PortalSignatureEnvelopeResponse'];
export type ListPortalSignatureEnvelopesResponse =
  ApiSchemas['ListPortalSignatureEnvelopesResponse'];
export type PublicSignatureEnvelopeResponse = ApiSchemas['PublicSignatureEnvelopeResponse'];
export type PublicVerifiedSigner = ApiSchemas['PublicVerifiedSigner'];
export type PublicSignatureVerifyResponse = ApiSchemas['PublicSignatureVerifyResponse'];

export type SignatureMode = SignatureEnvelopeResponse['signature_mode'];
export type SignatureDocumentType = SignatureEnvelopeResponse['document_type'];
export type SignatureEnvelopeStatus = SignatureEnvelopeResponse['status'];
export type SignatureSignerStatus = SignatureSignerResponse['status'];
export type SignatureSignerRole = SignatureSignerResponse['role'];
export type AdditionalSignerRole = AdditionalSignerInput['role'];
export type SignatureSignedVia = NonNullable<SignatureSignerResponse['signed_via']>;
export type SignatureOTPChannel = RequestSignatureOTPResponse['channel'];
export type SignatureTSAStatus = SignatureEnvelopeResponse['tsa_status'];
export type SignatureActorType = SignatureEventResponse['actor_type'];
export type SignatureDocumentVersion = NonNullable<
  NonNullable<ApiPaths['/api/v1/signatures/{id}/document']['get']['parameters']['query']>['version']
>;
export type ListSignatureEnvelopesQuery = NonNullable<
  ApiPaths['/api/v1/signatures']['get']['parameters']['query']
>;
export type ListPortalSignatureEnvelopesQuery = NonNullable<
  ApiPaths['/api/v1/portal/signatures']['get']['parameters']['query']
>;

// Launch Readiness: Subscriptions, Company Profile, Manual Invoices, Debt Agreements, Imports & Projections
export type OrganizationProfileResponse = ApiSchemas['OrganizationProfileResponse'];
export type UpdateOrganizationProfileRequest = ApiSchemas['UpdateOrganizationProfileRequest'];
export type OrganizationLogoURLResponse = ApiSchemas['OrganizationLogoURLResponse'];

export type CreateInvoiceRequest = ApiSchemas['CreateInvoiceRequest'];
export type CreateDebtAgreementRequest = ApiSchemas['CreateDebtAgreementRequest'];
export type DebtAgreementResponse = ApiSchemas['DebtAgreementResponse'];
export type ListDebtAgreementsResponse = ApiSchemas['ListDebtAgreementsResponse'];

export type SubscriptionPlanSpec = ApiSchemas['SubscriptionPlanSpec'];
export type SubscriptionUsageMetrics = ApiSchemas['SubscriptionUsageMetrics'];
export type SubscriptionFeatureAccess = ApiSchemas['SubscriptionFeatureAccess'];
export type SubscriptionStatusResponse = ApiSchemas['SubscriptionStatusResponse'];
export type CheckoutSubscriptionRequest = ApiSchemas['CheckoutSubscriptionRequest'];
export type PaidFeatureKey = keyof SubscriptionFeatureAccess;

export type PortfolioImportRowError = ApiSchemas['PortfolioImportRowError'];
export type PortfolioImportReport = ApiSchemas['PortfolioImportReport'];

export type CashflowProjectionMonth = ApiSchemas['CashflowProjectionMonth'];
export type CashflowProjectionTotals = ApiSchemas['CashflowProjectionTotals'];
export type CashflowProjectionResponse = ApiSchemas['CashflowProjectionResponse'];
