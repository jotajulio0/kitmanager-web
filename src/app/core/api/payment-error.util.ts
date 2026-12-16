import { HttpErrorResponse } from '@angular/common/http';
import { ParsedFieldError, ParsedProblemDetail, parseProblemDetail } from './problem-detail.util';

export type PaymentErrorContext = 'settings' | 'oauth' | 'staff-charge' | 'portal-charge';

export type PaymentErrorKind =
  | 'offline'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'not_configured'
  | 'missing_email'
  | 'unsupported_billing_type'
  | 'invalid_oauth_state'
  | 'invalid_credentials'
  | 'api_key_required'
  | 'amount_invalid'
  | 'active_charge_conflict'
  | 'invoice_not_chargeable'
  | 'validation'
  | 'rate_limited'
  | 'unavailable'
  | 'server_error'
  | 'generic';

export interface MappedPaymentError extends ParsedProblemDetail {
  kind: PaymentErrorKind;
}

const PORTUGUESE_HINT =
  /[áàâãéêíóôõúç]|\b(não|já|obrigatóri[oa]|inquilino|fatura|cobrança|locador|e-mail|endereço|tente novamente|aguarde)\b/i;

function extractRawPayload(error: unknown): {
  detail: string;
  title: string;
  fieldMessages: string[];
  fieldNames: string[];
} {
  if (!(error instanceof HttpErrorResponse) || typeof error.error !== 'object' || !error.error) {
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
  kind: PaymentErrorKind,
  title: string,
  detail: string,
  fieldErrors: ParsedFieldError[] = parsed.fieldErrors,
): MappedPaymentError {
  return {
    ...parsed,
    kind,
    title,
    detail,
    fieldErrors,
  };
}

/**
 * Maps RFC 7807 ProblemDetail HTTP errors from Payment Gateway Settings,
 * Mercado Pago OAuth, Staff Invoice Charges, and Tenant Portal 2ª Via endpoints
 * into natural Brazilian Portuguese (`pt-BR`) notifications, guaranteeing that
 * raw English backend strings never reach the UI.
 */
export function mapPaymentError(error: unknown, context: PaymentErrorContext): MappedPaymentError {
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
    if (context === 'settings') {
      if (/mercado\s*pago|oauth|not found|not configured/i.test(combinedText)) {
        return buildError(
          parsed,
          'not_configured',
          'Configuração não encontrada',
          'Conecte sua conta do Mercado Pago antes de atualizar as preferências.',
        );
      }
      return buildError(
        parsed,
        'not_found',
        'Configuração não encontrada',
        'Nenhuma configuração de gateway de pagamento foi encontrada.',
      );
    }

    return buildError(
      parsed,
      'not_found',
      'Registro não encontrado',
      'Fatura ou cobrança não encontrada.',
    );
  }

  if (status === 409) {
    if (/(active )?charge.*already exists|cobrança ativa/i.test(combinedText)) {
      return buildError(
        parsed,
        'active_charge_conflict',
        'Cobrança já existente',
        'Já existe uma cobrança ativa para esta fatura.',
      );
    }

    if (
      /already paid|cancell?ed|not chargeable|not payable|only pending or overdue|status/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'invoice_not_chargeable',
        'Fatura indisponível para cobrança',
        'Esta fatura não pode receber cobrança no status atual (paga ou cancelada).',
      );
    }

    return buildError(
      parsed,
      'active_charge_conflict',
      'Conflito de dados',
      'A operação não pôde ser concluída devido ao estado atual da fatura ou cobrança.',
    );
  }

  if (status === 429) {
    if (context === 'oauth') {
      return buildError(
        parsed,
        'rate_limited',
        'Muitas tentativas',
        'Muitas tentativas de conexão com o Mercado Pago. Aguarde um minuto e tente novamente.',
      );
    }

    if (context === 'portal-charge') {
      return buildError(
        parsed,
        'rate_limited',
        'Limite de solicitações atingido',
        'Você atingiu o limite de solicitações de 2ª via. Aguarde um instante e tente novamente.',
      );
    }

    return buildError(
      parsed,
      'rate_limited',
      'Gateway sobrecarregado',
      'O gateway de pagamento está temporariamente sobrecarregado. Tente novamente em instantes.',
    );
  }

  if (status === 503 || status === 502 || status === 504) {
    return buildError(
      parsed,
      'unavailable',
      'Gateway temporariamente indisponível',
      'A integração com o gateway de pagamento está temporariamente indisponível. Tente novamente em alguns minutos.',
    );
  }

  if (status === 422 || status === 400) {
    if (
      /oauth\s*state|state.*(invalid|expired|used|mismatch)|pkce|invalid_grant|authorization code/i.test(
        combinedText,
      ) ||
      (context === 'oauth' && /expired|invalid|already used/i.test(combinedText))
    ) {
      return buildError(
        parsed,
        'invalid_oauth_state',
        'Sessão de conexão expirada',
        'A sessão de conexão com o Mercado Pago expirou ou já foi utilizada. Tente conectar novamente.',
      );
    }

    if (
      /no active payment gateway|(payment gateway|gateway).*(not configured|inactive|disabled)|online payment.*(not enabled|disabled)|pagamento online.*não está habilitado/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'not_configured',
        'Pagamento online indisponível',
        context === 'portal-charge'
          ? 'O pagamento online via Pix/Boleto não está habilitado pelo locador no momento.'
          : 'Nenhum gateway de pagamento está ativo. Configure o Mercado Pago ou o Asaas nas configurações.',
      );
    }

    if (
      /(tenant.*email|email.*required|missing.*email|valid email|e-mail.*(obrigatóri|válido|cadastr)|cadastre.*e-mail|sem e-mail)/i.test(
        combinedText,
      )
    ) {
      if (context === 'portal-charge') {
        const portalDetail =
          raw.detail && PORTUGUESE_HINT.test(raw.detail)
            ? raw.detail
            : 'É necessário ter um e-mail válido cadastrado para emitir cobranças online. Entre em contato com o locador.';
        return buildError(parsed, 'missing_email', 'E-mail obrigatório', portalDetail);
      }

      return buildError(
        parsed,
        'missing_email',
        'E-mail do inquilino obrigatório',
        'É obrigatório cadastrar um e-mail válido para o inquilino antes de emitir cobranças via Mercado Pago.',
      );
    }

    if (
      /unsupported billing[_ ]?type|billing[_ ]?type.*(not supported|unsupported|not allowed)|undefined.*(not supported|mercado\s*pago)|only.*pix.*boleto/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'unsupported_billing_type',
        'Meio de pagamento não suportado',
        'Este meio de pagamento não é suportado pelo gateway ativo. Selecione Pix ou Boleto.',
      );
    }

    if (
      /invalid payment gateway credentials|(invalid|unauthorized|rejected).*api[_ ]?key|invalid.*credentials/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'invalid_credentials',
        'Credenciais inválidas',
        'Credenciais inválidas. Verifique a chave de API e o ambiente selecionado.',
      );
    }

    if (
      /api[_ ]?key.*(required|missing|empty|at least 10)/i.test(combinedText) ||
      raw.fieldNames.includes('api_key')
    ) {
      return buildError(
        parsed,
        'api_key_required',
        'Chave de API obrigatória',
        'Informe a chave de API do Asaas para concluir a configuração.',
      );
    }

    if (/amount.*(must be )?greater than zero|amount_cents/i.test(combinedText)) {
      return buildError(
        parsed,
        'amount_invalid',
        'Valor inválido para cobrança',
        'O valor da fatura precisa ser maior que zero para gerar uma cobrança.',
      );
    }

    if (
      /already paid|cancell?ed|not chargeable|not payable|only pending or overdue/i.test(
        combinedText,
      )
    ) {
      return buildError(
        parsed,
        'invoice_not_chargeable',
        'Fatura indisponível para cobrança',
        'Esta fatura não pode receber cobrança no status atual (paga ou cancelada).',
      );
    }

    if (
      /address|street|zip[_ ]?code|cep|neighborhood|city|state|boleto/i.test(combinedText) ||
      raw.fieldNames.some((f) =>
        [
          'zip_code',
          'cep',
          'street',
          'number',
          'neighborhood',
          'city',
          'state',
          'address',
        ].includes(f),
      )
    ) {
      return buildError(
        parsed,
        'validation',
        'Dados obrigatórios incompletos',
        'Verifique os dados obrigatórios da cobrança (incluindo o endereço completo do empreendimento para emissão de Boleto).',
      );
    }

    if (parsed.fieldErrors.length > 0) {
      return buildError(
        parsed,
        'validation',
        'Erro de validação',
        context === 'staff-charge' || context === 'portal-charge'
          ? 'Verifique os dados obrigatórios da cobrança (incluindo o endereço completo do empreendimento para emissão de Boleto).'
          : parsed.fieldErrors.map((fe) => fe.message).join(' '),
      );
    }

    if (raw.detail && PORTUGUESE_HINT.test(raw.detail)) {
      return buildError(parsed, 'validation', 'Não foi possível concluir', raw.detail);
    }

    return buildError(
      parsed,
      'validation',
      'Dados inválidos',
      context === 'staff-charge' || context === 'portal-charge'
        ? 'Verifique os dados obrigatórios da cobrança (incluindo o endereço completo do empreendimento para emissão de Boleto).'
        : 'Revise os dados informados e tente novamente.',
    );
  }

  if (status >= 500) {
    return buildError(
      parsed,
      'server_error',
      'Erro interno do servidor',
      'Ocorreu um erro inesperado. Tente novamente em instantes.',
    );
  }

  return buildError(
    parsed,
    'generic',
    parsed.title || 'Erro na operação',
    'Ocorreu um erro inesperado. Tente novamente em instantes.',
  );
}
