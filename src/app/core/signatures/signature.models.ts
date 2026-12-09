import type {
  AdditionalSignerInput,
  AdditionalSignerRole,
  CancelSignatureEnvelopeRequest,
  CreateSignatureEnvelopeRequest,
  LandlordSignerInput,
  ListPortalSignatureEnvelopesQuery,
  ListPortalSignatureEnvelopesResponse,
  ListSignatureEnvelopesQuery,
  ListSignatureEnvelopesResponse,
  MaskedSignerSummary,
  PortalSignatureEnvelopeResponse,
  PublicSignatureEnvelopeResponse,
  PublicSignatureVerifyResponse,
  PublicVerifiedSigner,
  RegenerateSignerLinkResponse,
  RequestSignatureOTPResponse,
  SignDocumentRequest,
  SignatureActorType,
  SignatureDocumentType,
  SignatureDocumentVersion,
  SignatureEnvelopeResponse,
  SignatureEnvelopeStatus,
  SignatureEventResponse,
  SignatureMode,
  SignatureOTPChannel,
  SignatureSignedVia,
  SignatureSignerResponse,
  SignatureSignerRole,
  SignatureSignerStatus,
  SignatureTSAStatus,
} from '../api/api-types';

/**
 * Canonical OpenAPI 3.0 Electronic Signature contract types re-exported directly
 * from the generated `src/app/core/api/schema.d.ts` via `api-types.ts`.
 */
export type {
  AdditionalSignerInput,
  AdditionalSignerRole,
  CancelSignatureEnvelopeRequest,
  CreateSignatureEnvelopeRequest,
  LandlordSignerInput,
  ListPortalSignatureEnvelopesQuery,
  ListPortalSignatureEnvelopesResponse,
  ListSignatureEnvelopesQuery,
  ListSignatureEnvelopesResponse,
  MaskedSignerSummary,
  PortalSignatureEnvelopeResponse,
  PublicSignatureEnvelopeResponse,
  PublicSignatureVerifyResponse,
  PublicVerifiedSigner,
  RegenerateSignerLinkResponse,
  RequestSignatureOTPResponse,
  SignDocumentRequest,
  SignatureActorType,
  SignatureDocumentType,
  SignatureDocumentVersion,
  SignatureEnvelopeResponse,
  SignatureEnvelopeStatus,
  SignatureEventResponse,
  SignatureMode,
  SignatureOTPChannel,
  SignatureSignedVia,
  SignatureSignerResponse,
  SignatureSignerRole,
  SignatureSignerStatus,
  SignatureTSAStatus,
};

/**
 * Known audit timeline event types emitted by the backend.
 * `SignatureEventResponse['event_type']` remains `string` per OpenAPI so
 * future event types deserialize safely without breaking strict typing.
 */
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

// Backwards-compatible aliases bound strictly to the generated OpenAPI types.
export type CreateEnvelopeRequest = CreateSignatureEnvelopeRequest;
export type CancelEnvelopeRequest = CancelSignatureEnvelopeRequest;
export type ListEnvelopesFilters = ListSignatureEnvelopesQuery;
export type ListPortalEnvelopesFilters = ListPortalSignatureEnvelopesQuery;
export type RequestOTPResponse = RequestSignatureOTPResponse;
export type SignerResponse = SignatureSignerResponse;
export type EventResponse = SignatureEventResponse;
export type EnvelopeResponse = SignatureEnvelopeResponse;
export type ListEnvelopesResponse = ListSignatureEnvelopesResponse;
export type PortalSignerSummary = MaskedSignerSummary;
export type PortalEnvelopeResponse = PortalSignatureEnvelopeResponse;
export type ListPortalEnvelopesResponse = ListPortalSignatureEnvelopesResponse;
export type PublicSignerSummary = MaskedSignerSummary;
export type PublicEnvelopeResponse = PublicSignatureEnvelopeResponse;
export type PublicVerifyResponse = PublicSignatureVerifyResponse;
