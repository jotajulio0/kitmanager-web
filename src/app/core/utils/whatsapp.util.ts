import { digitsOnly } from './document.util';
import { formatCentsToBrl } from './money.util';

export interface WhatsAppChargeDetails {
  tenantName?: string;
  unitIdentifier?: string;
  referenceMonth: string;
  amountCents: number;
  dueDate: string;
  invoiceUrl?: string | null;
  pixCopyPaste?: string | null;
}

export function normalizeBrazilianPhone(phone: string): string {
  const digits = digitsOnly(phone);
  if (!digits) {
    return '';
  }

  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }

  return `55${digits}`;
}

export function buildWhatsAppChargeMessage(details: WhatsAppChargeDetails): string {
  const greeting = details.tenantName ? `Olá, ${details.tenantName}!` : 'Olá!';
  const unitInfo = details.unitIdentifier ? ` (${details.unitIdentifier})` : '';

  const lines = [
    greeting,
    `Segue a cobrança referente a ${details.referenceMonth}${unitInfo}:`,
    `Valor: ${formatCentsToBrl(details.amountCents)}`,
    `Vencimento: ${details.dueDate}`,
  ];

  if (details.invoiceUrl) {
    lines.push(`Link da fatura: ${details.invoiceUrl}`);
  }

  if (details.pixCopyPaste) {
    lines.push('', 'Pix Copia e Cola:', details.pixCopyPaste);
  }

  return lines.join('\n');
}

/**
 * Normalizes a Brazilian phone number (prepending country code `55` when needed)
 * and builds an encoded `https://wa.me/55...` charge link.
 */
export function buildWhatsAppChargeUrl(
  phone: string,
  message: string | WhatsAppChargeDetails
): string {
  const normalizedPhone = normalizeBrazilianPhone(phone);
  const text = typeof message === 'string' ? message : buildWhatsAppChargeMessage(message);
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(text)}`;
}
