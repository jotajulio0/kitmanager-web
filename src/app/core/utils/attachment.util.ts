import { AttachmentCategory } from '../api/api-types';

export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const ALLOWED_ATTACHMENT_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf';

const CATEGORY_LABELS: Readonly<Record<AttachmentCategory, string>> = {
  INSPECTION_IN: 'Vistoria de Entrada',
  INSPECTION_OUT: 'Vistoria de Saída',
  ID_DOCUMENT: 'Documento de Identidade',
  INCOME_PROOF: 'Comprovante de Renda',
  CONTRACT_PDF: 'Contrato PDF',
  OTHER: 'Outro',
};

export function validateAttachmentFile(file: File | null | undefined): string | null {
  if (!file) {
    return 'Selecione um arquivo para enviar.';
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return 'O arquivo excede o limite máximo de 5 MB.';
  }

  const allowedTypes: readonly string[] = ALLOWED_ATTACHMENT_MIME_TYPES;
  if (!allowedTypes.includes(file.type)) {
    return 'Formato não suportado. Envie JPEG, PNG, WebP ou PDF.';
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function attachmentCategoryLabel(category: AttachmentCategory): string {
  return CATEGORY_LABELS[category] ?? category;
}
