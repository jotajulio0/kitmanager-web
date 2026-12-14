import { HttpErrorResponse } from '@angular/common/http';
import {
  ParsedFieldError,
  ParsedProblemDetail,
  parseProblemDetail,
  unwrapBlobHttpError,
} from '../api/problem-detail.util';

export type SignatureErrorKind =
  | 'offline'
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'gone'
  | 'payload_too_large'
  | 'validation'
  | 'rate_limited'
  | 'service_unavailable'
  | 'server_error'
  | 'generic';

export interface MappedSignatureError extends ParsedProblemDetail {
  kind: SignatureErrorKind;
  retryAfterSeconds?: number;
}

interface RawErrorPayload {
  title: string;
  detail: string;
  type: string;
  fieldMessages: string[];
  fieldNames: string[];
  retryAfterSeconds?: number;
}

function extractRawPayload(error: unknown): RawErrorPayload {
  if (!(error instanceof HttpErrorResponse) || typeof error.error !== 'object' || !error.error) {
    return { title: '', detail: '', type: '', fieldMessages: [], fieldNames: [] };
  }

  if (error.error instanceof Blob) {
    return { title: '', detail: '', type: '', fieldMessages: [], fieldNames: [] };
  }

  const body = error.error as Record<string, unknown>;
  const title = typeof body['title'] === 'string' ? body['title'].trim() : '';
  const detail = typeof body['detail'] === 'string' ? body['detail'].trim() : '';
  const type = typeof body['type'] === 'string' ? body['type'].trim() : '';
  const retryAfterBody =
    typeof body['retry_after_seconds'] === 'number' &&
    Number.isFinite(body['retry_after_seconds']) &&
    body['retry_after_seconds'] > 0
      ? Math.ceil(body['retry_after_seconds'])
      : undefined;

  const rawErrors = Array.isArray(body['errors']) ? body['errors'] : [];
  const fieldMessages: string[] = [];
  const fieldNames: string[] = [];

  for (const item of rawErrors) {
    if (typeof item === 'object' && item !== null) {
      const rec = item as Record<string, unknown>;
      if (typeof rec['message'] === 'string' && rec['message'].trim()) {
        fieldMessages.push(rec['message'].trim());
      }
      if (typeof rec['field'] === 'string' && rec['field'].trim()) {
        fieldNames.push(rec['field'].trim().toLowerCase());
      }
    }
  }

  return {
    title,
    detail,
    type,
    fieldMessages,
    fieldNames,
    retryAfterSeconds: retryAfterBody,
  };
}

/**
 * Extracts positive wait seconds from an HTTP `Retry-After` header (supporting
 * both delta-seconds and HTTP-date formats).
 */
export function parseRetryAfterSeconds(error: unknown, nowMs = Date.now()): number | undefined {
  if (!(error instanceof HttpErrorResponse)) {
    return undefined;
  }

  const rawHeader = error.headers?.get('Retry-After')?.trim();
  if (!rawHeader) {
    return undefined;
  }

  if (/^\d+$/.test(rawHeader)) {
    const parsedSeconds = Number.parseInt(rawHeader, 10);
    return parsedSeconds > 0 ? parsedSeconds : undefined;
  }

  const parsedDateMs = Date.parse(rawHeader);
  if (!Number.isNaN(parsedDateMs)) {
    const diffSeconds = Math.ceil((parsedDateMs - nowMs) / 1000);
    return diffSeconds > 0 ? diffSeconds : undefined;
  }

  return undefined;
}

function formatWaitDurationPtBr(seconds: number): string {
  const safe = Math.max(1, Math.ceil(seconds));
  return safe === 1 ? '1 segundo' : `${safe} segundos`;
}

function buildError(
  parsed: ParsedProblemDetail,
  kind: SignatureErrorKind,
  title: string,
  detail: string,
  retryAfterSeconds?: number,
  fieldErrors: ParsedFieldError[] = parsed.fieldErrors,
): MappedSignatureError {
  return {
    ...parsed,
    kind,
    title,
    detail,
    retryAfterSeconds,
    fieldErrors,
  };
}

/**
 * Maps RFC 7807 ProblemDetail errors (and HTTP status codes 400, 404, 409, 410,
 * 422, 429 with `Retry-After`, 503) from Electronic Signature endpoints into
 * clear Brazilian Portuguese (`pt-BR`) copy, never exposing raw stack traces or
 * untranslated backend strings.
 */
export function mapSignatureError(error: unknown, nowMs = Date.now()): MappedSignatureError {
  const parsed = parseProblemDetail(error);
  const raw = extractRawPayload(error);
  const combined = [raw.type, raw.title, raw.detail, ...raw.fieldMessages].join(' ');
  const status = parsed.status;
  const retryAfterSeconds = parseRetryAfterSeconds(error, nowMs) ?? raw.retryAfterSeconds;

  if (status === 0) {
    return buildError(
      parsed,
      'offline',
      'Sem conexão com o servidor',
      'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
    );
  }

  if (status === 401) {
    return buildError(
      parsed,
      'unauthorized',
      'Sessão expirada',
      'Sua sessão expirou ou não está autorizada. Faça login novamente para continuar.',
    );
  }

  if (status === 403) {
    return buildError(
      parsed,
      'forbidden',
      'Acesso negado',
      'Você não tem permissão para realizar esta ação neste envelope de assinatura.',
    );
  }

  if (status === 404) {
    if (/verify|hash|document/i.test(combined)) {
      return buildError(
        parsed,
        'not_found',
        'Documento não encontrado',
        'Nenhum documento assinado foi encontrado para este código de verificação ou link.',
      );
    }

    return buildError(
      parsed,
      'not_found',
      'Envelope não encontrado',
      'O documento ou envelope de assinatura solicitado não foi encontrado.',
    );
  }

  if (status === 410) {
    if (/cancel|revok|regenerat|replaced|invalidated/i.test(combined)) {
      return buildError(
        parsed,
        'gone',
        'Link indisponível',
        'Este link de assinatura foi cancelado ou substituído por um novo link.',
      );
    }

    if (/expir/i.test(combined)) {
      return buildError(
        parsed,
        'gone',
        'Link expirado',
        'Este link ou envelope de assinatura expirou. Solicite um novo link ao responsável.',
      );
    }

    return buildError(
      parsed,
      'gone',
      'Link expirado ou indisponível',
      'Este link de assinatura expirou ou não está mais disponível.',
    );
  }

  if (status === 413) {
    return buildError(
      parsed,
      'payload_too_large',
      'Requisição muito grande',
      'Os dados enviados excedem o tamanho máximo permitido.',
    );
  }

  if (status === 409) {
    if (/document.*already.*signed|this document has already been signed/i.test(combined)) {
      return buildError(
        parsed,
        'conflict',
        'Documento já assinado',
        'Este documento já foi assinado eletronicamente e não pode receber uma nova assinatura.',
      );
    }

    if (/active signature envelope already exists/i.test(combined)) {
      return buildError(
        parsed,
        'conflict',
        'Assinatura já em andamento',
        'Já existe um envelope de assinatura em andamento para este documento.',
      );
    }

    if (/already signed|signer.*signed/i.test(combined)) {
      return buildError(
        parsed,
        'conflict',
        'Documento já assinado',
        'Sua assinatura já foi registrada para este documento.',
      );
    }

    if (/cancel/i.test(combined)) {
      return buildError(
        parsed,
        'conflict',
        'Envelope cancelado',
        'Este envelope de assinatura foi cancelado e não aceita novas ações.',
      );
    }

    if (/completed|already completed|sealed/i.test(combined)) {
      return buildError(
        parsed,
        'conflict',
        'Envelope já concluído',
        'Este envelope de assinatura já foi concluído.',
      );
    }

    if (/expir/i.test(combined)) {
      return buildError(
        parsed,
        'conflict',
        'Envelope expirado',
        'Este envelope de assinatura expirou e não pode mais ser assinado.',
      );
    }

    if (/seal|retry/i.test(combined)) {
      return buildError(
        parsed,
        'conflict',
        'Selagem indisponível',
        'Não é possível reenviar a selagem no estado atual deste envelope.',
      );
    }

    return buildError(
      parsed,
      'conflict',
      'Conflito de estado',
      'Esta operação não pode ser concluída no estado atual do envelope de assinatura.',
    );
  }

  if (status === 429) {
    if (
      /attempt|max.*(tries|attempts)|too many (failed|invalid)|otp.*(locked|exceeded|limit)|verification.*(locked|exceeded)/i.test(
        combined,
      )
    ) {
      const suffix = retryAfterSeconds
        ? ` Tente novamente em ${formatWaitDurationPtBr(retryAfterSeconds)}.`
        : ' Solicite um novo código via WhatsApp para continuar.';
      return buildError(
        parsed,
        'rate_limited',
        'Limite de tentativas atingido',
        `Você excedeu o número máximo de tentativas do código de verificação.${suffix}`,
        retryAfterSeconds,
      );
    }

    if (retryAfterSeconds) {
      return buildError(
        parsed,
        'rate_limited',
        'Aguarde para tentar novamente',
        `Muitas solicitações em pouco tempo. Aguarde ${formatWaitDurationPtBr(retryAfterSeconds)} antes de tentar novamente.`,
        retryAfterSeconds,
      );
    }

    return buildError(
      parsed,
      'rate_limited',
      'Muitas solicitações',
      'Muitas solicitações em pouco tempo. Aguarde alguns instantes antes de tentar novamente.',
    );
  }

  if (status === 503) {
    if (/whatsapp|otp|delivery|provider|message|send/i.test(combined)) {
      return buildError(
        parsed,
        'service_unavailable',
        'Envio via WhatsApp indisponível',
        'Não foi possível enviar o código via WhatsApp no momento. Tente novamente em instantes.',
      );
    }

    return buildError(
      parsed,
      'service_unavailable',
      'Serviço temporariamente indisponível',
      'O serviço de assinatura eletrônica está temporariamente indisponível. Tente novamente em instantes.',
    );
  }

  if (status === 422 || status === 400) {
    if (/cpf.*(mismatch|does not match|not match|incorrect|wrong|different)/i.test(combined)) {
      return buildError(
        parsed,
        status === 400 ? 'bad_request' : 'validation',
        'CPF não confere',
        'O CPF informado não corresponde ao signatário cadastrado neste documento.',
      );
    }

    if (/invalid cpf|cpf.*invalid/i.test(combined) || raw.fieldNames.includes('cpf')) {
      return buildError(
        parsed,
        status === 400 ? 'bad_request' : 'validation',
        'CPF inválido',
        'Informe um CPF válido correspondente ao signatário deste documento.',
      );
    }

    if (/otp.*expir|code.*expir|expired.*(otp|code)/i.test(combined)) {
      return buildError(
        parsed,
        status === 400 ? 'bad_request' : 'validation',
        'Código expirado',
        'O código de verificação expirou. Solicite um novo código via WhatsApp.',
      );
    }

    if (
      /otp|verification code|invalid code|wrong code|code.*(mismatch|incorrect|invalid)|no active otp/i.test(
        combined,
      ) ||
      raw.fieldNames.includes('otp_code')
    ) {
      return buildError(
        parsed,
        status === 400 ? 'bad_request' : 'validation',
        'Código inválido',
        'Código de verificação inválido ou expirado. Confira os 6 dígitos enviados no WhatsApp.',
      );
    }

    if (
      /accepted_terms|consent|terms.*(required|must be accepted|not accepted)/i.test(combined) ||
      raw.fieldNames.includes('accepted_terms')
    ) {
      return buildError(
        parsed,
        status === 400 ? 'bad_request' : 'validation',
        'Aceite obrigatório',
        'É necessário ler e concordar com o documento e os termos da assinatura eletrônica avançada.',
      );
    }

    if (/phone|whatsapp/i.test(combined) || raw.fieldNames.includes('phone')) {
      return buildError(
        parsed,
        status === 400 ? 'bad_request' : 'validation',
        'Telefone inválido',
        'Informe um número de telefone/WhatsApp brasileiro válido com DDD.',
      );
    }

    if (parsed.fieldErrors.length > 0) {
      return buildError(
        parsed,
        status === 400 ? 'bad_request' : 'validation',
        'Erro de validação',
        parsed.fieldErrors.map((fe) => fe.message).join(' '),
      );
    }

    return buildError(
      parsed,
      status === 400 ? 'bad_request' : 'validation',
      status === 400 ? 'Requisição inválida' : 'Dados inválidos',
      'Revise os dados informados e tente novamente.',
    );
  }

  if (status >= 500) {
    return buildError(
      parsed,
      'server_error',
      'Erro interno do servidor',
      'Ocorreu uma falha inesperada no servidor. Tente novamente em instantes.',
    );
  }

  return buildError(
    parsed,
    'generic',
    'Erro na operação',
    'Não foi possível concluir a operação de assinatura. Tente novamente em instantes.',
  );
}

/**
 * Async variant of `mapSignatureError` for `responseType: 'blob'` PDF download
 * endpoints, decoding RFC 7807 JSON error blobs safely before mapping.
 */
export async function mapSignatureErrorAsync(
  error: unknown,
  nowMs = Date.now(),
): Promise<MappedSignatureError> {
  const unwrapped = await unwrapBlobHttpError(error);
  return mapSignatureError(unwrapped, nowMs);
}
