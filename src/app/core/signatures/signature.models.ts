export type SignatureMode = 'NATIVE_ADVANCED';

export type SignatureDocumentType =
  'LEASE_CONTRACT' | 'READJUSTMENT_AMENDMENT' | 'INSPECTION_REPORT';

export type SignatureEnvelopeStatus = 'PENDING' | 'SEALING' | 'COMPLETED' | 'CANCELED' | 'EXPIRED';

export type SignatureSignerStatus = 'PENDING' | 'SIGNED' | 'CANCELED';

export type SignatureSignerRole = 'LANDLORD' | 'TENANT' | 'GUARANTOR' | 'WITNESS';

export type SignatureSignedVia = 'STAFF' | 'PORTAL' | 'PUBLIC_LINK';

export type SignatureOTPChannel = 'WHATSAPP';

export type SignatureTSAStatus = 'NONE' | 'PENDING' | 'STAMPED' | 'FAILED';

export type SignatureEventType =
  | 'ENVELOPE_CREATED'
  | 'LINK_REGENERATED'
  | 'OTP_SENT'
  | 'OTP_FAILED'
  | 'DOCUMENT_SIGNED'
  | 'SEALING_STARTED'
  | 'SEALING_FAILED'
  | 'ENVELOPE_COMPLETED'
  | 'ENVELOPE_CANCELED'
  | 'ENVELOPE_EXPIRED';

export type SignatureDocumentVersion = 'original' | 'signed';

export type SignatureActorType = 'STAFF' | 'PORTAL' | 'PUBLIC_SIGNER' | 'SYSTEM';

export interface LandlordSignerInput {
  full_name: string;
  cpf: string;
  phone: string;
  email?: string;
}

export interface AdditionalSignerInput {
  role: 'GUARANTOR' | 'WITNESS';
  full_name: string;
  cpf: string;
  phone: string;
  email?: string;
}

export interface CreateEnvelopeRequest {
  document_type: SignatureDocumentType;
  lease_id: string;
  readjustment_id?: string;
  attachment_id?: string;
  title?: string;
  expires_in_days?: number;
  landlord_signer: LandlordSignerInput;
  additional_signers?: AdditionalSignerInput[];
}

export interface CancelEnvelopeRequest {
  reason?: string;
}

export interface SignDocumentRequest {
  otp_code: string;
  cpf: string;
  accepted_terms: boolean;
}

export interface ListEnvelopesFilters {
  lease_id?: string;
  document_type?: SignatureDocumentType;
  status?: SignatureEnvelopeStatus;
  limit?: number;
  offset?: number;
}

export interface ListPortalEnvelopesFilters {
  status?: SignatureEnvelopeStatus;
  limit?: number;
  offset?: number;
}

export interface RequestOTPResponse {
  channel: 'WHATSAPP';
  destination_masked: string;
  expires_at: string;
  resend_available_at: string;
}

export interface RegenerateSignerLinkResponse {
  envelope_id: string;
  signer_id: string;
  public_sign_url: string;
  expires_at: string;
}

export interface SignerResponse {
  id: string;
  role: SignatureSignerRole;
  user_id?: string;
  tenant_id?: string;
  full_name: string;
  cpf_masked: string;
  email_masked?: string;
  phone_masked: string;
  status: SignatureSignerStatus;
  public_sign_url?: string;
  signed_at?: string;
  signed_via?: SignatureSignedVia;
  signed_ip?: string;
  otp_channel?: SignatureOTPChannel;
  otp_provider_message_id?: string;
  consent_version?: string;
  created_at: string;
}

export interface EventResponse {
  id: string;
  signer_id?: string;
  event_type: SignatureEventType;
  actor_type: SignatureActorType;
  actor_id?: string;
  ip_address?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface EnvelopeResponse {
  id: string;
  organization_id: string;
  signature_mode: SignatureMode;
  document_type: SignatureDocumentType;
  lease_id: string;
  readjustment_id?: string;
  source_attachment_id?: string;
  title: string;
  status: SignatureEnvelopeStatus;
  original_sha256: string;
  original_size_bytes: number;
  final_sha256?: string;
  signed_size_bytes?: number;
  tsa_status: SignatureTSAStatus;
  tsa_authority_url?: string;
  tsa_stamped_at?: string;
  sealing_attempts: number;
  last_sealing_error?: string;
  expires_at: string;
  completed_at?: string;
  canceled_at?: string;
  canceled_reason?: string;
  verify_url?: string;
  consent_version: string;
  consent_text: string;
  signers?: SignerResponse[];
  events?: EventResponse[];
  created_at: string;
  updated_at: string;
}

export interface ListEnvelopesResponse {
  data: EnvelopeResponse[];
  total: number;
  limit: number;
  offset: number;
}

export interface PortalSignerSummary {
  role: SignatureSignerRole;
  masked_name: string;
  status: SignatureSignerStatus;
  signed_at?: string;
}

export interface PortalEnvelopeResponse {
  id: string;
  signature_mode: SignatureMode;
  document_type: SignatureDocumentType;
  lease_id: string;
  title: string;
  status: SignatureEnvelopeStatus;
  original_sha256: string;
  final_sha256?: string;
  tsa_status: SignatureTSAStatus;
  tsa_stamped_at?: string;
  expires_at: string;
  completed_at?: string;
  signed_pdf_ready: boolean;
  consent_version: string;
  consent_text: string;
  my_signer_id: string;
  my_role: SignatureSignerRole;
  my_status: SignatureSignerStatus;
  my_phone_masked: string;
  my_signed_at?: string;
  otp_channel: SignatureOTPChannel;
  other_signers?: PortalSignerSummary[];
  created_at: string;
}

export interface ListPortalEnvelopesResponse {
  data: PortalEnvelopeResponse[];
  total: number;
  limit: number;
  offset: number;
}

export interface PublicSignerSummary {
  role: SignatureSignerRole;
  masked_name: string;
  status: SignatureSignerStatus;
  signed_at?: string;
}

export interface PublicEnvelopeResponse {
  envelope_id: string;
  signature_mode: SignatureMode;
  document_type: SignatureDocumentType;
  title: string;
  organization_name: string;
  status: SignatureEnvelopeStatus;
  expires_at: string;
  completed_at?: string;
  original_sha256: string;
  final_sha256?: string;
  signed_pdf_ready: boolean;
  consent_version: string;
  consent_text: string;
  signer_role: SignatureSignerRole;
  signer_name: string;
  signer_cpf_masked: string;
  signer_phone_masked: string;
  signer_status: SignatureSignerStatus;
  signer_signed_at?: string;
  otp_channel: SignatureOTPChannel;
  otp_ready: boolean;
  other_signers: PublicSignerSummary[];
}

export interface PublicVerifiedSigner {
  role: SignatureSignerRole;
  masked_name: string;
  masked_cpf: string;
  status: SignatureSignerStatus;
  signed_at?: string;
  signed_via?: SignatureSignedVia;
  otp_channel?: SignatureOTPChannel;
}

export interface PublicVerifyResponse {
  valid: boolean;
  status: SignatureEnvelopeStatus;
  signature_mode: SignatureMode;
  document_type: SignatureDocumentType;
  title: string;
  organization_name: string;
  original_sha256: string;
  final_sha256?: string;
  completed_at?: string;
  tsa_status: SignatureTSAStatus;
  tsa_authority_url?: string;
  tsa_stamped_at?: string;
  signers: PublicVerifiedSigner[];
}
