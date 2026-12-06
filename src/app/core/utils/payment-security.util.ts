const MERCADO_PAGO_AUTH_HOST_REGEX = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.mercadopago\.com(?:\.br)?$/i;
const STRICT_BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;
const PNG_DATA_URL_PREFIX = /^data:image\/png;base64,/i;
const MIN_PIX_QR_BASE64_LENGTH = 16;
const MAX_PIX_QR_BASE64_LENGTH = 500_000;

const SENSITIVE_OAUTH_PARAMS = ['code', 'state', 'error', 'error_description'] as const;

/**
 * Validates that a Mercado Pago OAuth authorization URL uses HTTPS, has no embedded
 * credentials or non-default port, and points strictly to a `.mercadopago.com.br`
 * or `.mercadopago.com` host (e.g., `auth.mercadopago.com.br`).
 */
export function isTrustedMercadoPagoAuthorizeUrl(rawUrl: string | null | undefined): boolean {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  if (parsed.username || parsed.password || parsed.port !== '') {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  return MERCADO_PAGO_AUTH_HOST_REGEX.test(host);
}

/**
 * Validates an external payment URL (such as `bank_slip_url` or `invoice_url`),
 * strictly allowing only `https://` URLs with no embedded credentials.
 * Blocks `http:`, `javascript:`, `data:`, and malformed URLs.
 */
export function sanitizeExternalHttpsUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  return parsed.href;
}

/**
 * Validates a Pix QR code base64 image string and returns a strict
 * `data:image/png;base64,...` URI. Rejects SVG, HTML, non-PNG data URIs,
 * arbitrary schemes, and invalid base64 payloads.
 */
export function buildSafePixQrDataUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return null;
  }

  let payload = trimmed;
  if (PNG_DATA_URL_PREFIX.test(trimmed)) {
    payload = trimmed.replace(PNG_DATA_URL_PREFIX, '');
  } else if (trimmed.includes(':')) {
    // Reject non-PNG data URLs (e.g., data:image/svg+xml), javascript:, http:, etc.
    return null;
  }

  const cleaned = payload.replace(/\s+/g, '');
  if (
    cleaned.length < MIN_PIX_QR_BASE64_LENGTH ||
    cleaned.length > MAX_PIX_QR_BASE64_LENGTH ||
    cleaned.length % 4 !== 0 ||
    !STRICT_BASE64_REGEX.test(cleaned)
  ) {
    return null;
  }

  return `data:image/png;base64,${cleaned}`;
}

/**
 * Sanitizes an internal redirect URL used in `/login?returnUrl=...` so OAuth
 * callback query parameters (`code`, `state`, `error`) are never persisted into
 * login URLs or browser history.
 */
export function sanitizeReturnUrl(rawUrl: string | null | undefined): string | undefined {
  const trimmed = rawUrl?.trim();
  if (!trimmed || trimmed === '/' || !trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'https://kitnetmanager.invalid');
  } catch {
    return undefined;
  }

  if (parsed.pathname.endsWith('/mercadopago/callback')) {
    return '/settings/payments';
  }

  for (const param of SENSITIVE_OAUTH_PARAMS) {
    parsed.searchParams.delete(param);
  }

  const query = parsed.searchParams.toString();
  const normalized = query ? `${parsed.pathname}?${query}` : parsed.pathname;
  return normalized === '/' ? undefined : normalized;
}
