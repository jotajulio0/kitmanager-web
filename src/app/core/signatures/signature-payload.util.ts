import {
  AdditionalSignerInput,
  CancelSignatureEnvelopeRequest,
  CreateSignatureEnvelopeRequest,
  LandlordSignerInput,
  SignDocumentRequest,
} from './signature.models';

function buildLandlordSignerPayload(input: LandlordSignerInput): LandlordSignerInput {
  const payload: LandlordSignerInput = {
    full_name: input.full_name,
    cpf: input.cpf,
    phone: input.phone,
  };
  const email = input.email?.trim();
  if (email) {
    payload.email = email;
  }
  return payload;
}

function buildAdditionalSignerPayload(input: AdditionalSignerInput): AdditionalSignerInput {
  const payload: AdditionalSignerInput = {
    role: input.role,
    full_name: input.full_name,
    cpf: input.cpf,
    phone: input.phone,
  };
  const email = input.email?.trim();
  if (email) {
    payload.email = email;
  }
  return payload;
}

/**
 * Constructs a strict `CreateSignatureEnvelopeRequest` containing ONLY documented OpenAPI
 * fields so backend `DisallowUnknownFields` decoding can never reject extra keys.
 */
export function sanitizeCreateEnvelopeRequest(
  req: CreateSignatureEnvelopeRequest,
): CreateSignatureEnvelopeRequest {
  const payload: CreateSignatureEnvelopeRequest = {
    document_type: req.document_type,
    lease_id: req.lease_id,
    landlord_signer: buildLandlordSignerPayload(req.landlord_signer),
  };

  if (req.readjustment_id) {
    payload.readjustment_id = req.readjustment_id;
  }
  if (req.attachment_id) {
    payload.attachment_id = req.attachment_id;
  }
  const title = req.title?.trim();
  if (title) {
    payload.title = title;
  }
  if (typeof req.expires_in_days === 'number' && Number.isFinite(req.expires_in_days)) {
    payload.expires_in_days = Math.trunc(req.expires_in_days);
  }
  if (Array.isArray(req.additional_signers) && req.additional_signers.length > 0) {
    payload.additional_signers = req.additional_signers.map(buildAdditionalSignerPayload);
  }

  return payload;
}

/**
 * Constructs a strict `CancelSignatureEnvelopeRequest` containing ONLY documented fields.
 */
export function sanitizeCancelEnvelopeRequest(
  req?: CancelSignatureEnvelopeRequest,
): CancelSignatureEnvelopeRequest {
  const reason = req?.reason?.trim();
  return reason ? { reason } : {};
}

/**
 * Constructs a strict `SignDocumentRequest` containing ONLY documented fields.
 */
export function sanitizeSignDocumentRequest(req: SignDocumentRequest): SignDocumentRequest {
  return {
    otp_code: req.otp_code,
    cpf: req.cpf,
    accepted_terms: Boolean(req.accepted_terms),
  };
}
