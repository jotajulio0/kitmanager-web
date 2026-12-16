import { HttpErrorResponse } from '@angular/common/http';
import { PaymentErrorContext, mapPaymentError } from './payment-error.util';

function makeHttpError(
  status: number,
  detail?: string,
  extra: Record<string, unknown> = {},
): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: detail === undefined ? extra : { status, title: 'Error', detail, ...extra },
  });
}

const ENGLISH_LEAK_REGEX =
  /\b(invalid|expired|required|unsupported|credentials|oauth|tenant|invoice|charge|already exists|not found|rate limit|unavailable|failed|error)\b/i;

describe('mapPaymentError (pt-BR RFC 7807 error mapper)', () => {
  const cases: Array<{
    name: string;
    context: PaymentErrorContext;
    error: HttpErrorResponse;
    expectedKind: string;
    expectedDetail: string;
  }> = [
    {
      name: 'network offline (status 0)',
      context: 'settings',
      error: new HttpErrorResponse({ status: 0 }),
      expectedKind: 'offline',
      expectedDetail:
        'Não foi possível conectar ao servidor. Verifique sua conexão com a internet.',
    },
    {
      name: '401 session expired',
      context: 'oauth',
      error: makeHttpError(401, 'Access token expired'),
      expectedKind: 'unauthorized',
      expectedDetail: 'Sua sessão expirou. Faça login novamente para continuar.',
    },
    {
      name: '403 forbidden',
      context: 'settings',
      error: makeHttpError(403, 'Admin role required'),
      expectedKind: 'forbidden',
      expectedDetail: 'Você não tem permissão para realizar esta ação.',
    },
    {
      name: '404 invoice/charge not found',
      context: 'staff-charge',
      error: makeHttpError(404, 'Invoice not found'),
      expectedKind: 'not_found',
      expectedDetail: 'Fatura ou cobrança não encontrada.',
    },
    {
      name: '409 active charge exists',
      context: 'staff-charge',
      error: makeHttpError(409, 'An active charge already exists for this invoice'),
      expectedKind: 'active_charge_conflict',
      expectedDetail: 'Já existe uma cobrança ativa para esta fatura.',
    },
    {
      name: '409 invoice already paid / not chargeable',
      context: 'staff-charge',
      error: makeHttpError(409, 'Invoice is already paid and not chargeable'),
      expectedKind: 'invoice_not_chargeable',
      expectedDetail: 'Esta fatura não pode receber cobrança no status atual (paga ou cancelada).',
    },
    {
      name: '422 tenant email required (staff context)',
      context: 'staff-charge',
      error: makeHttpError(422, 'Tenant email is required for Mercado Pago charges'),
      expectedKind: 'missing_email',
      expectedDetail:
        'É obrigatório cadastrar um e-mail válido para o inquilino antes de emitir cobranças via Mercado Pago.',
    },
    {
      name: '422 tenant email required (portal English fallback)',
      context: 'portal-charge',
      error: makeHttpError(422, 'Tenant email is required'),
      expectedKind: 'missing_email',
      expectedDetail:
        'É necessário ter um e-mail válido cadastrado para emitir cobranças online. Entre em contato com o locador.',
    },
    {
      name: '422 unsupported billing type',
      context: 'staff-charge',
      error: makeHttpError(422, 'Unsupported billing_type UNDEFINED for Mercado Pago'),
      expectedKind: 'unsupported_billing_type',
      expectedDetail:
        'Este meio de pagamento não é suportado pelo gateway ativo. Selecione Pix ou Boleto.',
    },
    {
      name: '422 invalid/expired/used OAuth state',
      context: 'oauth',
      error: makeHttpError(422, 'Invalid, expired, or already used OAuth state'),
      expectedKind: 'invalid_oauth_state',
      expectedDetail:
        'A sessão de conexão com o Mercado Pago expirou ou já foi utilizada. Tente conectar novamente.',
    },
    {
      name: '422 invalid Asaas credentials',
      context: 'settings',
      error: makeHttpError(422, 'Invalid payment gateway credentials'),
      expectedKind: 'invalid_credentials',
      expectedDetail: 'Credenciais inválidas. Verifique a chave de API e o ambiente selecionado.',
    },
    {
      name: '422 api_key required',
      context: 'settings',
      error: makeHttpError(422, 'api_key is required when creating Asaas config'),
      expectedKind: 'api_key_required',
      expectedDetail: 'Informe a chave de API do Asaas para concluir a configuração.',
    },
    {
      name: '422 no active gateway (staff context)',
      context: 'staff-charge',
      error: makeHttpError(422, 'No active payment gateway configured for organization'),
      expectedKind: 'not_configured',
      expectedDetail:
        'Nenhum gateway de pagamento está ativo. Configure o Mercado Pago ou o Asaas nas configurações.',
    },
    {
      name: '422 online payment disabled (portal context)',
      context: 'portal-charge',
      error: makeHttpError(422, 'Online payment is not enabled for this organization'),
      expectedKind: 'not_configured',
      expectedDetail:
        'O pagamento online via Pix/Boleto não está habilitado pelo locador no momento.',
    },
    {
      name: '422 amount must be greater than zero',
      context: 'staff-charge',
      error: makeHttpError(422, 'Invoice amount must be greater than zero'),
      expectedKind: 'amount_invalid',
      expectedDetail: 'O valor da fatura precisa ser maior que zero para gerar uma cobrança.',
    },
    {
      name: '422 missing property address for Boleto',
      context: 'staff-charge',
      error: makeHttpError(422, 'Property zip_code and street are required for Boleto'),
      expectedKind: 'validation',
      expectedDetail:
        'Verifique os dados obrigatórios da cobrança (incluindo o endereço completo do empreendimento para emissão de Boleto).',
    },
    {
      name: '429 OAuth rate limit',
      context: 'oauth',
      error: makeHttpError(429, 'Rate limit exceeded'),
      expectedKind: 'rate_limited',
      expectedDetail:
        'Muitas tentativas de conexão com o Mercado Pago. Aguarde um minuto e tente novamente.',
    },
    {
      name: '429 Portal 2ª via rate limit',
      context: 'portal-charge',
      error: makeHttpError(429, 'Too many requests'),
      expectedKind: 'rate_limited',
      expectedDetail:
        'Você atingiu o limite de solicitações de 2ª via. Aguarde um instante e tente novamente.',
    },
    {
      name: '429 Staff gateway rate limit',
      context: 'staff-charge',
      error: makeHttpError(429, 'Too many requests to provider'),
      expectedKind: 'rate_limited',
      expectedDetail:
        'O gateway de pagamento está temporariamente sobrecarregado. Tente novamente em instantes.',
    },
    {
      name: '503 OAuth not configured / gateway unavailable',
      context: 'oauth',
      error: makeHttpError(503, 'Mercado Pago OAuth is not configured on this server'),
      expectedKind: 'unavailable',
      expectedDetail:
        'A integração com o gateway de pagamento está temporariamente indisponível. Tente novamente em alguns minutos.',
    },
    {
      name: '500 unexpected server error',
      context: 'settings',
      error: makeHttpError(500, 'unexpected nil pointer dereference'),
      expectedKind: 'server_error',
      expectedDetail: 'Ocorreu um erro inesperado. Tente novamente em instantes.',
    },
  ];

  for (const tc of cases) {
    it(`maps ${tc.name} to natural pt-BR without leaking English`, () => {
      const mapped = mapPaymentError(tc.error, tc.context);
      expect(mapped.kind).toBe(tc.expectedKind);
      expect(mapped.detail).toBe(tc.expectedDetail);
      expect(ENGLISH_LEAK_REGEX.test(mapped.detail)).toBe(false);
    });
  }

  it('preserves friendly pt-BR portal missing-email message from backend', () => {
    const mapped = mapPaymentError(
      makeHttpError(422, 'Cadastre seu e-mail com a imobiliária para gerar o boleto.'),
      'portal-charge',
    );
    expect(mapped.kind).toBe('missing_email');
    expect(mapped.detail).toBe('Cadastre seu e-mail com a imobiliária para gerar o boleto.');
  });
});
