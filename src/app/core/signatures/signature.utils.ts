import { DestroyRef } from '@angular/core';
import { KmPillTone } from '../../shared/components/status-pill/km-status-pill.component';
import {
  EnvelopeResponse,
  SignatureDocumentType,
  SignatureEnvelopeStatus,
  SignatureEventType,
  SignatureSignedVia,
  SignatureSignerRole,
  SignatureSignerStatus,
  SignatureTSAStatus,
} from './signature.models';

export interface SignatureBadgeDescriptor {
  label: string;
  tone: KmPillTone;
}

const DOCUMENT_TYPE_LABELS: Readonly<Record<SignatureDocumentType, string>> = {
  LEASE_CONTRACT: 'Contrato de Locação',
  READJUSTMENT_AMENDMENT: 'Aditivo de Reajuste',
  INSPECTION_REPORT: 'Laudo de Vistoria',
};

const ENVELOPE_STATUS_BADGES: Readonly<Record<SignatureEnvelopeStatus, SignatureBadgeDescriptor>> =
  {
    PENDING: { label: 'Aguardando assinaturas', tone: 'warning' },
    SEALING: { label: 'Selando documento', tone: 'info' },
    COMPLETED: { label: 'Concluído', tone: 'success' },
    CANCELED: { label: 'Cancelado', tone: 'neutral' },
    EXPIRED: { label: 'Expirado', tone: 'danger' },
  };

const SIGNER_STATUS_BADGES: Readonly<Record<SignatureSignerStatus, SignatureBadgeDescriptor>> = {
  PENDING: { label: 'Pendente', tone: 'warning' },
  SIGNED: { label: 'Assinado', tone: 'success' },
  CANCELED: { label: 'Cancelado', tone: 'neutral' },
};

const SIGNER_ROLE_LABELS: Readonly<Record<SignatureSignerRole, string>> = {
  LANDLORD: 'Locador',
  TENANT: 'Inquilino',
  GUARANTOR: 'Fiador',
  WITNESS: 'Testemunha',
};

const SIGNED_VIA_LABELS: Readonly<Record<SignatureSignedVia, string>> = {
  STAFF: 'Painel Administrativo',
  PORTAL: 'Portal do Inquilino',
  PUBLIC_LINK: 'Link Público',
};

const TSA_STATUS_BADGES: Readonly<Record<SignatureTSAStatus, SignatureBadgeDescriptor>> = {
  NONE: { label: 'Sem carimbo de tempo', tone: 'neutral' },
  PENDING: { label: 'Carimbo pendente', tone: 'warning' },
  STAMPED: { label: 'Carimbo de tempo aplicado', tone: 'success' },
  FAILED: { label: 'Falha no carimbo de tempo', tone: 'danger' },
};

const EVENT_TYPE_LABELS: Readonly<Record<SignatureEventType, string>> = {
  ENVELOPE_CREATED: 'Envelope criado',
  LINK_REGENERATED: 'Link de assinatura regenerado',
  OTP_SENT: 'Código enviado via WhatsApp',
  OTP_FAILED: 'Falha no envio do código via WhatsApp',
  DOCUMENT_SIGNED: 'Documento assinado',
  SEALING_STARTED: 'Selagem criptográfica iniciada',
  SEALING_FAILED: 'Falha na selagem criptográfica',
  ENVELOPE_COMPLETED: 'Envelope concluído',
  ENVELOPE_CANCELED: 'Envelope cancelado',
  ENVELOPE_EXPIRED: 'Envelope expirado',
};

function lookupRecord<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

export function signatureDocumentTypeLabel(type: SignatureDocumentType | null | undefined): string {
  if (!type) {
    return 'Documento';
  }
  return lookupRecord(DOCUMENT_TYPE_LABELS, type) ?? type;
}

export function signatureEnvelopeStatusBadge(
  status: SignatureEnvelopeStatus | null | undefined,
): SignatureBadgeDescriptor {
  if (!status) {
    return { label: '—', tone: 'neutral' };
  }
  return lookupRecord(ENVELOPE_STATUS_BADGES, status) ?? { label: status, tone: 'neutral' };
}

export function signatureEnvelopeStatusLabel(
  status: SignatureEnvelopeStatus | null | undefined,
): string {
  return signatureEnvelopeStatusBadge(status).label;
}

export function signatureSignerStatusBadge(
  status: SignatureSignerStatus | string | null | undefined,
): SignatureBadgeDescriptor {
  if (!status) {
    return { label: '—', tone: 'neutral' };
  }
  return lookupRecord(SIGNER_STATUS_BADGES, status) ?? { label: status, tone: 'neutral' };
}

export function signatureSignerStatusLabel(
  status: SignatureSignerStatus | string | null | undefined,
): string {
  return signatureSignerStatusBadge(status).label;
}

export function signatureSignerRoleLabel(
  role: SignatureSignerRole | string | null | undefined,
): string {
  if (!role) {
    return 'Signatário';
  }
  return lookupRecord(SIGNER_ROLE_LABELS, role) ?? role;
}

export function signatureSignedViaLabel(via: SignatureSignedVia | null | undefined): string {
  if (!via) {
    return 'Não informado';
  }
  return lookupRecord(SIGNED_VIA_LABELS, via) ?? via;
}

export function signatureTsaStatusBadge(
  status: SignatureTSAStatus | null | undefined,
): SignatureBadgeDescriptor {
  if (!status) {
    return { label: '—', tone: 'neutral' };
  }
  return lookupRecord(TSA_STATUS_BADGES, status) ?? { label: status, tone: 'neutral' };
}

export function signatureTsaStatusLabel(status: SignatureTSAStatus | null | undefined): string {
  return signatureTsaStatusBadge(status).label;
}

export function signatureEventTypeLabel(
  type: SignatureEventType | string | null | undefined,
): string {
  if (!type) {
    return 'Evento';
  }
  return lookupRecord(EVENT_TYPE_LABELS, type) ?? 'Evento de assinatura';
}

export function isBlockingEnvelopeStatus(
  status: SignatureEnvelopeStatus | string | null | undefined,
): boolean {
  return status === 'COMPLETED' || status === 'PENDING' || status === 'SEALING';
}

/**
 * Finds a blocking envelope (COMPLETED prioritized over PENDING/SEALING) matching predicate.
 * Envelopes that were CANCELED or EXPIRED do not block creating a new signature envelope.
 */
export function findBlockingEnvelope(
  envelopes: readonly EnvelopeResponse[],
  predicate: (envelope: EnvelopeResponse) => boolean,
): EnvelopeResponse | null {
  let activeMatch: EnvelopeResponse | null = null;
  for (const envelope of envelopes) {
    if (!isBlockingEnvelopeStatus(envelope.status) || !predicate(envelope)) {
      continue;
    }
    if (envelope.status === 'COMPLETED') {
      return envelope;
    }
    if (!activeMatch) {
      activeMatch = envelope;
    }
  }
  return activeMatch;
}

/**
 * Keeps strictly ASCII decimal digits (`0-9`), rejecting Unicode numerals and punctuation.
 */
export function stripNonAsciiDigits(value: string | null | undefined): string {
  return value ? value.replace(/[^0-9]/g, '') : '';
}

/**
 * Formats partial or complete CPF input using strictly ASCII digits as `000.000.000-00`.
 */
export function formatSignatureCpf(value: string | null | undefined): string {
  const digits = stripNonAsciiDigits(value).slice(0, 11);
  if (digits.length <= 3) {
    return digits;
  }
  if (digits.length <= 6) {
    return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  }
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

/**
 * Strict Brazilian CPF mod-11 validator accepting only ASCII digits and standard
 * CPF formatting characters (`.`, `-`, whitespace).
 */
export function isValidSignatureCpf(value: string | null | undefined): boolean {
  if (!value || !/^[0-9.\-\s]+$/.test(value)) {
    return false;
  }

  const digits = stripNonAsciiDigits(value);
  if (digits.length !== 11 || /^([0-9])\1{10}$/.test(digits)) {
    return false;
  }

  const computeCheckDigit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i++) {
      sum += (digits.charCodeAt(i) - 48) * (length + 1 - i);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  return (
    computeCheckDigit(9) === digits.charCodeAt(9) - 48 &&
    computeCheckDigit(10) === digits.charCodeAt(10) - 48
  );
}

/**
 * Formats Brazilian phone numbers incrementally using strictly ASCII digits as
 * `(00) 0000-0000` or `(00) 00000-0000`, stripping an optional `+55` country prefix.
 */
export function formatSignaturePhoneBr(value: string | null | undefined): string {
  let digits = stripNonAsciiDigits(value);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);

  if (digits.length === 0) {
    return '';
  }
  if (digits.length <= 2) {
    return `(${digits}`;
  }
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Extracts up to 6 ASCII digits for WhatsApp OTP verification codes.
 */
export function sanitizeOtpCode(value: string | null | undefined): string {
  return stripNonAsciiDigits(value).slice(0, 6);
}

async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }

  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler os bytes do arquivo.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo selecionado.'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Computes the lowercase 64-character SHA-256 hexadecimal digest of a local
 * `File` or `Blob` using the browser Web Crypto API.
 */
export async function computeBlobSha256Hex(fileOrBlob: Blob): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      'Cálculo de hash SHA-256 indisponível neste navegador ou em conexão não segura.',
    );
  }

  const buffer = await readBlobAsArrayBuffer(fileOrBlob);
  const hashBuffer = await subtle.digest('SHA-256', buffer);
  const hashBytes = new Uint8Array(hashBuffer);
  let hex = '';
  for (let i = 0; i < hashBytes.length; i++) {
    hex += hashBytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Safely triggers a PDF `Blob` download in the browser and always revokes the
 * temporary Object URL via `finally` + `setTimeout` so no memory leaks occur.
 */
export function downloadSignaturePdfBlob(blob: Blob, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const normalizedName = filename.trim() || 'documento-assinado.pdf';
  const safeFilename = normalizedName.toLowerCase().endsWith('.pdf')
    ? normalizedName
    : `${normalizedName}.pdf`;

  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = safeFilename;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 0);
  }
}

/**
 * Manages a single Blob Object URL tied to an Angular `DestroyRef`, guaranteeing
 * `URL.revokeObjectURL(...)` is called whenever the URL is replaced, cleared, or
 * the owning component is destroyed.
 */
export class ManagedBlobUrl {
  private currentUrl: string | null = null;

  constructor(destroyRef?: DestroyRef) {
    destroyRef?.onDestroy(() => this.revoke());
  }

  get url(): string | null {
    return this.currentUrl;
  }

  replace(blob: Blob): string {
    this.revoke();
    this.currentUrl = URL.createObjectURL(blob);
    return this.currentUrl;
  }

  revoke(): void {
    if (this.currentUrl) {
      URL.revokeObjectURL(this.currentUrl);
      this.currentUrl = null;
    }
  }
}
