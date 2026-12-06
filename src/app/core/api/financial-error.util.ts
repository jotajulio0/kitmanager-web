import { HttpErrorResponse } from '@angular/common/http';
import {
  ParsedFieldError,
  ParsedProblemDetail,
  parseProblemDetail,
  unwrapBlobHttpError,
} from './problem-detail.util';

export type FinancialErrorContext = 'readjustment' | 'economic-indices' | 'reports' | 'export';

export type FinancialErrorKind =
  | 'offline'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'lease_not_active'
  | 'recent_readjustment'
  | 'range_too_large'
  | 'invalid_period_or_year'
  | 'invalid_effective_month'
  | 'fixed_requires_custom_rate'
  | 'invalid_custom_rate'
  | 'insufficient_index_data'
  | 'sync_rate_limited'
  | 'bcb_unavailable'
  | 'validation'
  | 'server_error'
  | 'generic';

export interface MappedFinancialError extends ParsedProblemDetail {
  kind: FinancialErrorKind;
}

function extractRawPayload(error: unknown): {
  detail: string;
  title: string;
  fieldMessages: string[];
  fieldNames: string[];
} {
  if (!(error instanceof HttpErrorResponse) || typeof error.error !== 'object' || !error.error) {
    return { detail: '', title: '', fieldMessages: [], fieldNames: [] };
  }

  if (error.error instanceof Blob) {
    return { detail: '', title: '', fieldMessages: [], fieldNames: [] };
  }

  const body = error.error as Record<string, unknown>;
  const detail = typeof body['detail'] === 'string' ? body['detail'].trim() : '';
  const title = typeof body['title'] === 'string' ? body['title'].trim() : '';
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

  return { detail, title, fieldMessages, fieldNames };
}

function buildError(
  parsed: ParsedProblemDetail,
  kind: FinancialErrorKind,
  title: string,
  detail: string,
  fieldErrors: ParsedFieldError[] = parsed.fieldErrors,
): MappedFinancialError {
  return {
    ...parsed,
    kind,
    title,
    detail,
    fieldErrors,
  };
}

/**
 * Maps RFC 7807 ProblemDetail HTTP errors from Phase 5 Part 1 endpoints
 * (Economic Indices, Lease Annual Readjustment, Amendment PDF, and Financial Reports)
 * into natural Brazilian Portuguese (`pt-BR`) notifications, guaranteeing that
 * raw English backend strings never reach the UI.
 */
export function mapFinancialError(
  error: unknown,
  context: FinancialErrorContext,
): MappedFinancialError {
  const parsed = parseProblemDetail(error);
  const raw = extractRawPayload(error);
  const combinedText = [raw.title, raw.detail, ...raw.fieldMessages].join(' ');
  const status = parsed.status;

  if (status === 0) {
    return buildError(
      parsed,
      'offline',
      'Sem conexão com o servidor',
      'Não foi possível conectar ao servidor. Verifique sua conexão com a internet.',
    );
  }

  if (status === 401) {
    return buildError(
      parsed,
      'unauthorized',
      'Sessão expirada',
      'Sua sessão expirou. Faça login novamente para continuar.',
    );
  }

  if (status === 403) {
    return buildError(
      parsed,
      'forbidden',
      'Acesso negado',
      'Você não tem permissão para realizar esta ação.',
    );
  }

  if (status === 404) {
    return buildError(
      parsed,
      'not_found',
      'Registro não encontrado',
      'Registro não encontrado ou indisponível para sua organização.',
    );
  }

  if (status === 409) {
    if (
      /already readjusted|recent readjustment|11\s*months|force|reajuste extraordinário/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'recent_readjustment',
        'Reajuste recente detectado',
        'Este contrato já foi reajustado nos últimos 11 meses. Marque a opção para confirmar um reajuste extraordinário.',
      );
    }

    if (
      /not active|already ended|already terminated|ended lease|canceled|only active/i.test(
        combinedText,
      ) ||
      context === 'readjustment'
    ) {
      return buildError(
        parsed,
        'lease_not_active',
        'Contrato não está ativo',
        'Apenas contratos ativos podem receber reajuste.',
      );
    }

    return buildError(
      parsed,
      'generic',
      'Conflito de dados',
      'A operação não pôde ser concluída devido ao estado atual do registro.',
    );
  }

  if (status === 429) {
    return buildError(
      parsed,
      'sync_rate_limited',
      'Limite de sincronizações atingido',
      'Muitas tentativas de sincronização com o Banco Central. Aguarde um minuto e tente novamente.',
    );
  }

  if (status === 502 || status === 503 || status === 504) {
    if (
      context === 'economic-indices' ||
      /bcb|sgs|banco central|index|indic|provider|upstream|sync/i.test(combinedText)
    ) {
      return buildError(
        parsed,
        'bcb_unavailable',
        'Serviço do Banco Central indisponível',
        'O serviço do Banco Central está temporariamente indisponível. Tente novamente em instantes.',
      );
    }

    return buildError(
      parsed,
      'bcb_unavailable',
      'Serviço temporariamente indisponível',
      'O serviço do Banco Central está temporariamente indisponível. Tente novamente em instantes.',
    );
  }

  if (status === 422 || status === 400) {
    if (
      /(range|period|interval|span|months).*(exceed|more than|max|24)|24\s*months/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'range_too_large',
        'Período excede o limite',
        'O período selecionado não pode ultrapassar 24 meses.',
      );
    }

    if (
      /fixed.*(custom[_ ]?rate|manual|required)|custom[_ ]?rate.*required.*fixed/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'fixed_requires_custom_rate',
        'Percentual manual obrigatório',
        'Contratos com índice Fixo exigem informar manualmente o percentual de reajuste.',
      );
    }

    if (
      /allow[_ ]?negative|negative.*(rate|percent|readjust)|custom[_ ]?rate/i.test(combinedText) ||
      raw.fieldNames.includes('custom_rate_percent') ||
      raw.fieldNames.includes('allow_negative')
    ) {
      return buildError(
        parsed,
        'invalid_custom_rate',
        'Percentual de reajuste inválido',
        'Percentual de reajuste inválido. Para aplicar redução (taxa negativa), marque explicitamente a opção de permitir redução.',
      );
    }

    if (
      /(insufficient|missing|not enough|incomplete).*(index|indices|bcb|ipca|igp-?m|data|observations|months)|12\s*months.*(index|indices|data)/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'insufficient_index_data',
        'Histórico de índices insuficiente',
        'Ainda não há 12 meses completos do índice oficial sincronizados para este período. Sincronize os índices do Banco Central ou informe uma taxa manual.',
      );
    }

    if (
      /effective[_ ]?month|too far ahead|before.*(lease\s*)?start|before.*last\s*readjustment/i.test(
        combinedText,
      ) ||
      raw.fieldNames.includes('effective_month')
    ) {
      return buildError(
        parsed,
        'invalid_effective_month',
        'Competência de vigência inválida',
        'A competência de vigência informada é inválida. Selecione uma competência válida até o próximo mês de faturamento.',
      );
    }

    if (
      /year|date range|invalid.*(from|to|period|month)|from.*after.*to|2000|2100/i.test(
        combinedText,
      ) ||
      raw.fieldNames.some((f) => ['from', 'to', 'year', 'months'].includes(f))
    ) {
      return buildError(
        parsed,
        'invalid_period_or_year',
        'Período ou ano inválido',
        'Informe um período ou ano válido (entre 2000 e 2100).',
      );
    }

    if (parsed.fieldErrors.length > 0) {
      return buildError(
        parsed,
        'validation',
        'Erro de validação',
        parsed.fieldErrors.map((fe) => fe.message).join(' '),
      );
    }

    return buildError(
      parsed,
      'validation',
      'Dados inválidos',
      'Revise os parâmetros informados e tente novamente.',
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
    parsed.title || 'Erro na operação',
    'Não foi possível concluir a operação. Tente novamente em instantes.',
  );
}

/**
 * Async variant of `mapFinancialError` for `responseType: 'blob'` requests (PDF/CSV exports).
 * Safely decodes RFC 7807 JSON error blobs before applying the pt-BR error mapper.
 */
export async function mapFinancialErrorAsync(
  error: unknown,
  context: FinancialErrorContext,
): Promise<MappedFinancialError> {
  const unwrapped = await unwrapBlobHttpError(error);
  return mapFinancialError(unwrapped, context);
}

/**
 * Translates raw `SyncSeriesResult.error` strings from `POST /api/v1/economic-indices/sync`
 * into safe pt-BR copy so upstream English error messages are never displayed.
 */
export function translateSyncSeriesError(rawError: string | null | undefined): string {
  const trimmed = rawError?.trim() ?? '';
  if (!trimmed) {
    return '';
  }

  if (/timeout|timed out|deadline/i.test(trimmed)) {
    return 'Tempo limite excedido ao consultar o Banco Central.';
  }

  if (/429|rate limit|too many/i.test(trimmed)) {
    return 'Limite de consultas ao Banco Central atingido temporariamente.';
  }

  if (/502|503|504|unavailable|unreachable|connection|network|dns/i.test(trimmed)) {
    return 'O serviço do Banco Central está temporariamente indisponível.';
  }

  return 'Não foi possível sincronizar esta série no momento. Tente novamente em instantes.';
}
