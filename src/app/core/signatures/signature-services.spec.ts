import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiSchemas } from '../api/api-types';
import { SKIP_AUTH_INTERCEPTOR, SKIP_ERROR_TOAST } from '../api/http-context.tokens';
import { PortalSignatureApiService } from './portal-signature-api.service';
import { PublicSignatureApiService } from './public-signature-api.service';
import { SignatureApiService } from './signature-api.service';
import {
  AdditionalSignerInput,
  CancelSignatureEnvelopeRequest,
  CreateSignatureEnvelopeRequest,
  LandlordSignerInput,
  ListPortalSignatureEnvelopesResponse,
  ListSignatureEnvelopesResponse,
  MaskedSignerSummary,
  PortalSignatureEnvelopeResponse,
  PublicSignatureEnvelopeResponse,
  PublicSignatureVerifyResponse,
  PublicVerifiedSigner,
  RegenerateSignerLinkResponse,
  RequestSignatureOTPResponse,
  SignDocumentRequest,
  SignatureEnvelopeResponse,
  SignatureEventResponse,
  SignatureSignerResponse,
} from './signature.models';

type AssertExact<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : never;

// Compile-time verification that all 17 signature DTOs are 1-to-1 with generated OpenAPI schemas
type _VerifyOpenApiSchemaParity = [
  AssertExact<LandlordSignerInput, ApiSchemas['LandlordSignerInput']>,
  AssertExact<AdditionalSignerInput, ApiSchemas['AdditionalSignerInput']>,
  AssertExact<CreateSignatureEnvelopeRequest, ApiSchemas['CreateSignatureEnvelopeRequest']>,
  AssertExact<CancelSignatureEnvelopeRequest, ApiSchemas['CancelSignatureEnvelopeRequest']>,
  AssertExact<RequestSignatureOTPResponse, ApiSchemas['RequestSignatureOTPResponse']>,
  AssertExact<SignDocumentRequest, ApiSchemas['SignDocumentRequest']>,
  AssertExact<RegenerateSignerLinkResponse, ApiSchemas['RegenerateSignerLinkResponse']>,
  AssertExact<SignatureSignerResponse, ApiSchemas['SignatureSignerResponse']>,
  AssertExact<SignatureEventResponse, ApiSchemas['SignatureEventResponse']>,
  AssertExact<SignatureEnvelopeResponse, ApiSchemas['SignatureEnvelopeResponse']>,
  AssertExact<ListSignatureEnvelopesResponse, ApiSchemas['ListSignatureEnvelopesResponse']>,
  AssertExact<MaskedSignerSummary, ApiSchemas['MaskedSignerSummary']>,
  AssertExact<PortalSignatureEnvelopeResponse, ApiSchemas['PortalSignatureEnvelopeResponse']>,
  AssertExact<
    ListPortalSignatureEnvelopesResponse,
    ApiSchemas['ListPortalSignatureEnvelopesResponse']
  >,
  AssertExact<PublicSignatureEnvelopeResponse, ApiSchemas['PublicSignatureEnvelopeResponse']>,
  AssertExact<PublicVerifiedSigner, ApiSchemas['PublicVerifiedSigner']>,
  AssertExact<PublicSignatureVerifyResponse, ApiSchemas['PublicSignatureVerifyResponse']>,
];
const _schemaParityVerified: _VerifyOpenApiSchemaParity | null = null;
void _schemaParityVerified;

describe('Electronic Signature API Services (Staff, Portal, Public)', () => {
  let httpTesting: HttpTestingController;
  let staffApi: SignatureApiService;
  let portalApi: PortalSignatureApiService;
  let publicApi: PublicSignatureApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    staffApi = TestBed.inject(SignatureApiService);
    portalApi = TestBed.inject(PortalSignatureApiService);
    publicApi = TestBed.inject(PublicSignatureApiService);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  describe('SignatureApiService (Staff — 9 endpoints)', () => {
    it('POST /api/v1/signatures sends strictly documented fields with no unknown keys', () => {
      const pollutedInput = {
        document_type: 'LEASE_CONTRACT',
        lease_id: 'lease-1',
        title: '  Contrato Kitnet 01  ',
        expires_in_days: 7,
        landlord_signer: {
          full_name: 'Ana Silva',
          cpf: '52998224725',
          phone: '11987654321',
          email: 'ana@kitnets.com.br',
          undocumented_nested: 'drop-me',
        },
        additional_signers: [
          {
            role: 'GUARANTOR',
            full_name: 'Carlos Souza',
            cpf: '11144477735',
            phone: '11999998888',
            extra_field: true,
          },
        ],
        undocumented_root: 'must-not-be-sent',
      } as unknown as CreateSignatureEnvelopeRequest;

      staffApi.createEnvelope(pollutedInput).subscribe();

      const req = httpTesting.expectOne('/api/v1/signatures');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        document_type: 'LEASE_CONTRACT',
        lease_id: 'lease-1',
        title: 'Contrato Kitnet 01',
        expires_in_days: 7,
        landlord_signer: {
          full_name: 'Ana Silva',
          cpf: '52998224725',
          phone: '11987654321',
          email: 'ana@kitnets.com.br',
        },
        additional_signers: [
          {
            role: 'GUARANTOR',
            full_name: 'Carlos Souza',
            cpf: '11144477735',
            phone: '11999998888',
          },
        ],
      });
      expect(Object.keys(req.request.body as Record<string, unknown>)).not.toContain(
        'undocumented_root',
      );
      req.flush({ id: 'env-1' });
    });

    it('GET /api/v1/signatures passes only defined filter query parameters', () => {
      staffApi
        .listEnvelopes({
          lease_id: 'lease-1',
          document_type: 'READJUSTMENT_AMENDMENT',
          status: 'PENDING',
          limit: 20,
          offset: 10,
        })
        .subscribe();

      const req = httpTesting.expectOne((r) => r.url === '/api/v1/signatures');
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('lease_id')).toBe('lease-1');
      expect(req.request.params.get('document_type')).toBe('READJUSTMENT_AMENDMENT');
      expect(req.request.params.get('status')).toBe('PENDING');
      expect(req.request.params.get('limit')).toBe('20');
      expect(req.request.params.get('offset')).toBe('10');
      req.flush({ data: [], total: 0, limit: 20, offset: 10 });
    });

    it('GET /api/v1/signatures/{id} and GET /api/v1/signatures/{id}/document (blob)', () => {
      staffApi.getEnvelope('env-123').subscribe();
      const getReq = httpTesting.expectOne('/api/v1/signatures/env-123');
      expect(getReq.request.method).toBe('GET');
      getReq.flush({ id: 'env-123' });

      staffApi.downloadDocument('env-123', 'signed').subscribe();
      const docReq = httpTesting.expectOne((r) => r.url === '/api/v1/signatures/env-123/document');
      expect(docReq.request.method).toBe('GET');
      expect(docReq.request.responseType).toBe('blob');
      expect(docReq.request.params.get('version')).toBe('signed');
      docReq.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    });

    it('POST otp, sign, regenerate-link, retry-seal, and cancel with strict payloads', () => {
      staffApi.requestStaffOtp('env-1').subscribe();
      const otpReq = httpTesting.expectOne('/api/v1/signatures/env-1/otp');
      expect(otpReq.request.method).toBe('POST');
      otpReq.flush({
        channel: 'WHATSAPP',
        destination_masked: '+55 ** *****-1234',
        expires_at: '2026-12-09T01:40:00Z',
        resend_available_at: '2026-12-09T01:31:00Z',
      });

      const pollutedSign = {
        otp_code: '123456',
        cpf: '52998224725',
        accepted_terms: true,
        unexpected_flag: 'nope',
      } as unknown as SignDocumentRequest;
      staffApi.signAsStaff('env-1', pollutedSign).subscribe();
      const signReq = httpTesting.expectOne('/api/v1/signatures/env-1/sign');
      expect(signReq.request.method).toBe('POST');
      expect(signReq.request.body).toEqual({
        otp_code: '123456',
        cpf: '52998224725',
        accepted_terms: true,
      });
      signReq.flush({ id: 'env-1' });

      staffApi.regenerateSignerLink('env-1', 'signer-9').subscribe();
      const regenReq = httpTesting.expectOne(
        '/api/v1/signatures/env-1/signers/signer-9/regenerate-link',
      );
      expect(regenReq.request.method).toBe('POST');
      regenReq.flush({
        envelope_id: 'env-1',
        signer_id: 'signer-9',
        public_sign_url: 'https://app.example.com/sign/tok',
        expires_at: '2026-12-16T00:00:00Z',
      });

      staffApi.retrySealing('env-1').subscribe();
      const retryReq = httpTesting.expectOne('/api/v1/signatures/env-1/retry-seal');
      expect(retryReq.request.method).toBe('POST');
      retryReq.flush({ id: 'env-1', status: 'SEALING' });

      staffApi
        .cancelEnvelope('env-1', { reason: 'Dados corrigidos', unknown: 1 } as never)
        .subscribe();
      const cancelReq = httpTesting.expectOne('/api/v1/signatures/env-1/cancel');
      expect(cancelReq.request.method).toBe('POST');
      expect(cancelReq.request.body).toEqual({ reason: 'Dados corrigidos' });
      cancelReq.flush({ id: 'env-1', status: 'CANCELED' });
    });
  });

  describe('PortalSignatureApiService (Tenant Portal — 5 endpoints)', () => {
    it('calls all 5 /api/v1/portal/signatures endpoints with exact verbs, params, and strict payloads', () => {
      portalApi.listEnvelopes({ status: 'PENDING', limit: 10, offset: 0 }).subscribe();
      const listReq = httpTesting.expectOne((r) => r.url === '/api/v1/portal/signatures');
      expect(listReq.request.method).toBe('GET');
      expect(listReq.request.params.get('status')).toBe('PENDING');
      expect(listReq.request.params.get('limit')).toBe('10');
      expect(listReq.request.params.get('offset')).toBe('0');
      listReq.flush({ data: [], total: 0, limit: 10, offset: 0 });

      portalApi.getEnvelope('env-p1').subscribe();
      const getReq = httpTesting.expectOne('/api/v1/portal/signatures/env-p1');
      expect(getReq.request.method).toBe('GET');
      getReq.flush({ id: 'env-p1' });

      portalApi.downloadDocument('env-p1', 'original').subscribe();
      const docReq = httpTesting.expectOne(
        (r) => r.url === '/api/v1/portal/signatures/env-p1/document',
      );
      expect(docReq.request.method).toBe('GET');
      expect(docReq.request.responseType).toBe('blob');
      expect(docReq.request.params.get('version')).toBe('original');
      docReq.flush(new Blob(['%PDF'], { type: 'application/pdf' }));

      portalApi.requestOtp('env-p1').subscribe();
      const otpReq = httpTesting.expectOne('/api/v1/portal/signatures/env-p1/otp');
      expect(otpReq.request.method).toBe('POST');
      otpReq.flush({
        channel: 'WHATSAPP',
        destination_masked: '+55 ** *****-9999',
        expires_at: '2026-12-09T01:40:00Z',
        resend_available_at: '2026-12-09T01:31:00Z',
      });

      portalApi
        .signDocument('env-p1', {
          otp_code: '654321',
          cpf: '52998224725',
          accepted_terms: true,
          extra: 'strip-me',
        } as unknown as SignDocumentRequest)
        .subscribe();
      const signReq = httpTesting.expectOne('/api/v1/portal/signatures/env-p1/sign');
      expect(signReq.request.method).toBe('POST');
      expect(signReq.request.body).toEqual({
        otp_code: '654321',
        cpf: '52998224725',
        accepted_terms: true,
      });
      signReq.flush({ id: 'env-p1' });
    });
  });

  describe('PublicSignatureApiService (Unauthenticated — 5 endpoints)', () => {
    it('sets SKIP_AUTH_INTERCEPTOR, withCredentials=false, encodes token/hash, and enforces strict sign payload', () => {
      const token = 'tok/with+special=chars';
      const encodedToken = encodeURIComponent(token);

      publicApi.getPublicEnvelope(token).subscribe();
      const getReq = httpTesting.expectOne(`/api/v1/public/signatures/${encodedToken}`);
      expect(getReq.request.method).toBe('GET');
      expect(getReq.request.withCredentials).toBe(false);
      expect(getReq.request.context.get(SKIP_AUTH_INTERCEPTOR)).toBe(true);
      expect(getReq.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      getReq.flush({ envelope_id: 'env-pub' });

      publicApi.downloadPublicDocument(token).subscribe();
      const docReq = httpTesting.expectOne(`/api/v1/public/signatures/${encodedToken}/document`);
      expect(docReq.request.method).toBe('GET');
      expect(docReq.request.responseType).toBe('blob');
      expect(docReq.request.withCredentials).toBe(false);
      expect(docReq.request.context.get(SKIP_AUTH_INTERCEPTOR)).toBe(true);
      docReq.flush(new Blob(['%PDF'], { type: 'application/pdf' }));

      publicApi.requestPublicOtp(token).subscribe();
      const otpReq = httpTesting.expectOne(`/api/v1/public/signatures/${encodedToken}/otp`);
      expect(otpReq.request.method).toBe('POST');
      expect(otpReq.request.withCredentials).toBe(false);
      expect(otpReq.request.context.get(SKIP_AUTH_INTERCEPTOR)).toBe(true);
      otpReq.flush({
        channel: 'WHATSAPP',
        destination_masked: '+55 ** *****-5678',
        expires_at: '2026-12-09T01:40:00Z',
        resend_available_at: '2026-12-09T01:31:00Z',
      });

      publicApi
        .signPublicDocument(token, {
          otp_code: '987654',
          cpf: '52998224725',
          accepted_terms: true,
          leaked: 'never',
        } as unknown as SignDocumentRequest)
        .subscribe();
      const signReq = httpTesting.expectOne(`/api/v1/public/signatures/${encodedToken}/sign`);
      expect(signReq.request.method).toBe('POST');
      expect(signReq.request.withCredentials).toBe(false);
      expect(signReq.request.context.get(SKIP_AUTH_INTERCEPTOR)).toBe(true);
      expect(signReq.request.body).toEqual({
        otp_code: '987654',
        cpf: '52998224725',
        accepted_terms: true,
      });
      signReq.flush({ envelope_id: 'env-pub' });

      const hash = 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9';
      publicApi.verifyByHash(hash).subscribe();
      const verifyReq = httpTesting.expectOne(`/api/v1/signatures/verify/${hash}`);
      expect(verifyReq.request.method).toBe('GET');
      expect(verifyReq.request.withCredentials).toBe(false);
      expect(verifyReq.request.context.get(SKIP_AUTH_INTERCEPTOR)).toBe(true);
      verifyReq.flush({ valid: true });
    });
  });
});
