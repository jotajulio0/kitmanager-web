import { HttpErrorResponse } from '@angular/common/http';
import { FieldError, ProblemDetail } from './api-types';

export interface ParsedFieldError {
  field: string;
  code: string;
  message: string;
}

export interface ParsedProblemDetail {
  type?: string;
  status: number;
  title: string;
  detail: string;
  requestId?: string;
  fieldErrors: ParsedFieldError[];
}

interface RawInvalidParam {
  name?: string;
  field?: string;
  code?: string;
  reason?: string;
  message?: string;
}

interface RawProblemPayload extends Partial<ProblemDetail> {
  invalid_params?: RawInvalidParam[];
}

type DetailReplacement = string | ((match: RegExpMatchArray) => string);

const PORTUGUESE_HINT_REGEX =
  /[áàâãéêíóôõúç]|\b(não|já|informe|inválid[oa]|obrigatóri[oa]|tente novamente|faça login|permissão|encontrad[oa]|fatura|contrato|inquilino|unidade|imóvel|empreendimento|senha|e-mail|usuário|organização|chamado|despesa|cobrança|recibo|arquivo|campo|selecione)\b/i;

const ENGLISH_HINT_REGEX =
  /\b(must|should|cannot|can't|already|invalid|required|missing|failed|failure|unable|please|does not|do not|is not|are not|not found|not allowed|not enabled|not configured|not available|too many|too large|too short|too long|exceeds|expired|locked|disabled|inactive|unauthorized|forbidden|conflict|duplicate|malformed|unexpected|error|timeout|timed out|unavailable|at least|at most|greater than|less than|between|characters|bad request|unprocessable|unsupported|payload|request|server|user|email|password|token|account|lease|invoice|tenant|unit|property|ticket|expense|charge|attachment)\b/i;

const TITLE_TRANSLATIONS: Readonly<Record<string, string>> = {
  'bad request': 'Requisição inválida',
  unauthorized: 'Sessão expirada ou credenciais inválidas',
  'invalid credentials': 'Credenciais inválidas',
  'payment required': 'Assinatura necessária',
  forbidden: 'Acesso negado',
  'not found': 'Registro não encontrado',
  'method not allowed': 'Método não permitido',
  conflict: 'Conflito de dados',
  'idempotency conflict': 'Conflito de idempotência',
  gone: 'Recurso indisponível',
  'payload too large': 'Arquivo ou conteúdo muito grande',
  'request entity too large': 'Arquivo ou conteúdo muito grande',
  'unsupported media type': 'Tipo de arquivo não suportado',
  'unprocessable entity': 'Erro de validação',
  'unprocessable content': 'Erro de validação',
  'validation error': 'Erro de validação',
  'validation failed': 'Erro de validação',
  'too many requests': 'Muitas solicitações',
  'rate limit exceeded': 'Muitas solicitações',
  'quota exceeded': 'Limite mensal atingido',
  'whatsapp quota exceeded': 'Limite mensal atingido',
  'internal server error': 'Erro interno do servidor',
  'bad gateway': 'Erro de comunicação com o servidor',
  'service unavailable': 'Serviço temporariamente indisponível',
  'gateway timeout': 'Tempo limite de resposta esgotado',
  'password change required': 'Alteração de senha obrigatória',
  'account locked': 'Conta bloqueada',
  'gateway error': 'Erro no gateway de pagamento',
  'payment gateway error': 'Erro no gateway de pagamento',
};

const DETAIL_TRANSLATION_RULES: ReadonlyArray<readonly [RegExp, DetailReplacement]> = [
  // Auth, users, team & portal access
  [
    /active paid subscription|requires an active paid subscription|trial.*expired|free trial/i,
    'Esta funcionalidade exige uma assinatura ativa. Escolha um plano em Configurações → Plano e Assinatura.',
  ],
  [
    /monthly electronic signature quota reached|signature.*quota/i,
    'Você atingiu o limite mensal de assinaturas eletrônicas do seu plano atual. Faça upgrade em Configurações → Plano e Assinatura.',
  ],
  [
    /cannot switch to a plan whose property limit is below/i,
    'Não é possível migrar para este plano porque você possui mais empreendimentos ativos do que o limite permitido.',
  ],
  [
    /cannot switch to a plan whose unit limit is below/i,
    'Não é possível migrar para este plano porque você possui mais unidades ativas do que o limite permitido.',
  ],
  [
    /property limit|unit limit|plan limit/i,
    'Você atingiu o limite de empreendimentos ou unidades do seu plano atual. Faça upgrade em Configurações → Plano e Assinatura para continuar.',
  ],
  [
    /user.*email.*already (registered|exists|in use)|email.*already (registered|exists|in use)|duplicate.*email/i,
    'Já existe um usuário cadastrado com este e-mail.',
  ],
  [
    /(organization|org).*document.*already|cnpj.*already (registered|exists|in use)/i,
    'Já existe uma organização cadastrada com este documento.',
  ],
  [
    /(tenant).*cpf.*already|cpf.*already (registered|exists|in use)/i,
    'Já existe um inquilino cadastrado com este CPF.',
  ],
  [/document.*already (registered|exists|in use)/i, 'Este documento já está cadastrado.'],
  [/invalid cpf or password/i, 'CPF ou senha inválidos.'],
  [/invalid (email or password|credentials|username or password)/i, 'E-mail ou senha inválidos.'],
  [
    /temporary password|password change required|must change.*password/i,
    'Você precisa alterar sua senha temporária antes de acessar o portal.',
  ],
  [
    /(current|old) password.*(incorrect|invalid|wrong|mismatch|does not match)/i,
    'A senha atual informada está incorreta.',
  ],
  [
    /new password.*(must be different|same as current|cannot be the same)/i,
    'A nova senha deve ser diferente da senha atual.',
  ],
  [/cannot deactivate.*(own account|yourself|self)/i, 'Você não pode desativar sua própria conta.'],
  [/cannot deactivate.*(last )?admin/i, 'Não é possível desativar este administrador.'],
  [
    /account.*(temporarily )?locked|too many failed (login )?attempts/i,
    'Conta temporariamente bloqueada devido a múltiplas tentativas inválidas. Tente novamente mais tarde.',
  ],
  [
    /(user|account|portal access|portal account).*(deactivated|inactive|disabled|revoked)/i,
    'Esta conta está desativada.',
  ],
  [
    /refresh token|session.*expired|token.*expired|token.*revoked/i,
    'Sua sessão expirou. Faça login novamente.',
  ],
  [
    /(missing|invalid).*(authorization|bearer|access )?token|authentication required/i,
    'Sessão expirada ou não autorizada. Faça login novamente.',
  ],
  [
    /insufficient permission|permission denied|not allowed to perform|forbidden|admin(s)? only|requires? admin/i,
    'Você não tem permissão para executar esta ação.',
  ],
  [
    /portal (access|account).*already exists|tenant already has portal/i,
    'Este inquilino já possui acesso ao portal.',
  ],
  [/tenant.*anonymized/i, 'Este inquilino foi anonimizado e não pode receber esta operação.'],

  // Properties & units
  [
    /property.*active lease|cannot delete property.*active/i,
    'Não é possível excluir o empreendimento pois há unidades com contrato ativo.',
  ],
  [
    /unit.*active lease|cannot delete unit.*active/i,
    'Não é possível excluir a unidade pois ela possui um contrato ativo.',
  ],
  [
    /unit.*identifier.*already|duplicate unit|unit.*already exists/i,
    'Já existe uma unidade com este identificador neste empreendimento.',
  ],
  [/unit.*(not available|occupied)/i, 'A unidade selecionada não está disponível para locação.'],
  [/\bproperty not found\b/i, 'Empreendimento não encontrado.'],
  [/\bunit not found\b/i, 'Unidade não encontrada.'],

  // Tenants
  [
    /tenant.*(active lease|open invoice)|cannot (delete|anonymize) tenant/i,
    'Não é possível concluir a operação enquanto o inquilino possuir contratos ativos ou faturas em aberto.',
  ],
  [/\btenant not found\b/i, 'Inquilino não encontrado.'],
  [/\binvalid cpf\b/i, 'CPF inválido. Verifique os dígitos informados.'],
  [/\binvalid cnpj\b/i, 'CNPJ inválido. Verifique os dígitos informados.'],

  // Leases & annual readjustment
  [/\blease not found\b/i, 'Registro não encontrado ou indisponível para sua organização.'],
  [/\breadjustment not found\b/i, 'Registro não encontrado ou indisponível para sua organização.'],
  [
    /(already|recently)\s+readjusted|within\s+(the\s+)?(last\s+)?11\s*months|recent readjustment/i,
    'Este contrato já foi reajustado nos últimos 11 meses. Marque a opção para confirmar um reajuste extraordinário.',
  ],
  [
    /lease.*(not active|already terminated|already ended)|only active leases/i,
    'Apenas contratos ativos podem receber reajuste.',
  ],
  [
    /fixed.*(requires?|must provide|needs?).*custom[_ ]?rate|custom[_ ]?rate.*(required|mandatory).*fixed/i,
    'Contratos com índice Fixo exigem informar manualmente o percentual de reajuste.',
  ],
  [
    /negative.*(custom[_ ]?rate|rate|readjustment).*allow[_ ]?negative|allow[_ ]?negative.*(required|must be true)|custom[_ ]?rate.*(invalid|out of range|between -50)/i,
    'Percentual de reajuste inválido. Para aplicar redução (taxa negativa), marque explicitamente a opção de permitir redução.',
  ],
  [
    /effective[_ ]?month.*(invalid|before|after|future|ahead|start|last readjustment)|cannot.*effective[_ ]?month/i,
    'A competência de vigência informada é inválida. Selecione uma competência válida até o próximo mês de faturamento.',
  ],
  [
    /(insufficient|missing|not enough|incomplete).*(index|indices|bcb|ipca|igp-?m|monthly)\s*(data|observations|rates|months)?|12\s*months.*(index|indices|data)/i,
    'Ainda não há 12 meses completos do índice oficial sincronizados para este período. Sincronize os índices do Banco Central ou informe uma taxa manual.',
  ],
  [
    /(range|period|interval|span).*(exceed|more than|max(imum)?|at most|cannot exceed).*24\s*months|24\s*months.*(max|limit|exceed)/i,
    'O período selecionado não pode ultrapassar 24 meses.',
  ],
  [
    /(invalid|out of range).*(date range|period|year|from|to)|year.*(between|2000|2100)|from.*after.*to|start.*after.*end/i,
    'Informe um período ou ano válido (entre 2000 e 2100).',
  ],
  [
    /(bcb|sgs|banco central|economic indic|index provider).*(rate limit|too many)/i,
    'Muitas tentativas de sincronização com o Banco Central. Aguarde um minuto e tente novamente.',
  ],
  [
    /(bcb|sgs|banco central|economic indic|index provider).*(unavailable|unreachable|timeout|timed out|failed|error|not configured|disabled)/i,
    'O serviço do Banco Central está temporariamente indisponível. Tente novamente em instantes.',
  ],
  [
    /end[_ ]?date.*after.*start[_ ]?date/i,
    'A data de término deve ser posterior à data de início.',
  ],
  [
    /overlap(ping|s)?.*lease|lease.*overlap/i,
    'Já existe um contrato ativo no período informado para esta unidade.',
  ],

  // Invoices, charges & payment gateway
  [/\binvoice not found\b/i, 'Fatura não encontrada.'],
  [/invoice.*already paid/i, 'Esta fatura já foi paga.'],
  [/invoice.*cancell?ed/i, 'Esta fatura foi cancelada e não pode ser alterada.'],
  [
    /(only|must be) pending or overdue/i,
    'Esta operação só é permitida para faturas pendentes ou vencidas.',
  ],
  [
    /receipt.*only.*paid|invoice must be paid/i,
    'O recibo está disponível apenas para faturas pagas.',
  ],
  [
    /invalid,?\s*expired,?\s*(or\s*already\s*used\s*)?oauth\s*state|oauth\s*state.*(invalid|expired|used|mismatch|not found)|pkce.*(invalid|expired|mismatch)/i,
    'A sessão de conexão com o Mercado Pago expirou ou já foi utilizada. Tente conectar novamente.',
  ],
  [
    /mercado\s*pago.*oauth.*(not configured|disabled|unavailable)|oauth.*not configured/i,
    'A integração com o gateway de pagamento está temporariamente indisponível. Tente novamente em alguns minutos.',
  ],
  [
    /tenant.*email.*(required|missing|empty)|missing.*tenant.*email|valid email.*(mercado\s*pago|charge)/i,
    'É obrigatório cadastrar um e-mail válido para o inquilino antes de emitir cobranças via Mercado Pago.',
  ],
  [
    /unsupported billing[_ ]?type|billing[_ ]?type.*(not supported|unsupported|not allowed)|undefined.*(not supported|mercado\s*pago)/i,
    'Este meio de pagamento não é suportado pelo gateway ativo. Selecione Pix ou Boleto.',
  ],
  [
    /invalid payment gateway credentials|(invalid|unauthorized|rejected).*asaas.*(api[_ ]?key|key|token)|asaas.*invalid.*(api[_ ]?key|credentials)/i,
    'Credenciais inválidas. Verifique a chave de API e o ambiente selecionado.',
  ],
  [
    /api[_ ]?key\s*(is\s*)?required/i,
    'Informe a chave de API do Asaas para concluir a configuração.',
  ],
  [
    /amount.*(must be )?greater than zero|amount_cents.*positive/i,
    'O valor da fatura precisa ser maior que zero para gerar uma cobrança.',
  ],
  [
    /no active payment gateway|(payment gateway|gateway).*(not configured|inactive|disabled)|online payment.*(not enabled|disabled)/i,
    'O pagamento online não está configurado ou habilitado para esta organização.',
  ],
  [/(active )?charge.*already exists/i, 'Já existe uma cobrança ativa para esta fatura.'],
  [
    /invoice.*(not chargeable|not payable)/i,
    'Esta fatura não pode receber cobrança no status atual (paga ou cancelada).',
  ],
  [/no active charge|charge not found/i, 'Nenhuma cobrança ativa encontrada para esta fatura.'],
  [
    /idempotency/i,
    'Conflito de idempotência: esta requisição já foi enviada com dados diferentes.',
  ],
  [
    /sandbox checkout requires.*test buyer email|testuser\.com|real or test users/i,
    'Em modo de teste (Sandbox), informe o e-mail de uma Conta de Teste compradora do Mercado Pago (@testuser.com).',
  ],
  [
    /payer email cannot be the same account|payer_equals_collector/i,
    'Não é possível assinar usando o mesmo e-mail da conta vendedora do Mercado Pago. Informe outro e-mail de comprador.',
  ],
  [
    /subscription payment was not authorized|payment.*not authorized/i,
    'O pagamento da assinatura não foi autorizado pelo Mercado Pago. Confira os dados do cartão (e, em modo Sandbox, use o e-mail de uma conta de teste @testuser.com) e tente novamente.',
  ],
  [
    /asaas|mercado\s*pago|payment (gateway|provider)/i,
    'Falha na comunicação com o gateway de pagamento. Verifique as credenciais e tente novamente.',
  ],

  // Notifications & WhatsApp
  [
    /monthly.*(whatsapp )?quota.*(exceeded|reached|limit)|whatsapp.*quota.*(exceeded|reached|exhausted)/i,
    'O limite mensal de envios de WhatsApp da organização foi atingido.',
  ],
  [
    /(due_reminder_second_days|second.*reminder).*less than.*(due_reminder_first_days|first.*reminder)/i,
    'O segundo lembrete deve ocorrer menos dias antes do vencimento do que o primeiro.',
  ],
  [
    /admin_whatsapp_phone.*(required|missing|empty|not configured)|admin.*(phone|whatsapp).*(required|missing|not configured)/i,
    'Informe o número de WhatsApp do administrador para ativar alertas administrativos.',
  ],
  [
    /(invalid|valid).*brazilian.*(phone|whatsapp)|admin_whatsapp_phone.*invalid|invalid whatsapp phone/i,
    'Informe um número de WhatsApp brasileiro válido com DDD (ex.: (11) 98765-4321).',
  ],
  [
    /(whatsapp|admin.*alerts?|admin.*notifications?).*(disabled|not enabled|inactive)/i,
    'Ative as notificações do WhatsApp e os alertas administrativos antes de enviar uma mensagem de teste.',
  ],
  [
    /(whatsapp|meta|provider).*(rejected|recipient.*not.*whatsapp|not registered|undeliverable|invalid recipient)/i,
    'O provedor do WhatsApp recusou a mensagem de teste. Verifique se o número cadastrado possui conta ativa no WhatsApp.',
  ],
  [
    /(whatsapp|meta|notification).*(provider|service|api|gateway).*(unavailable|disabled|not configured|timeout|timed out|failed|error)/i,
    'O serviço de envio do WhatsApp está temporariamente indisponível. Tente novamente em alguns minutos.',
  ],

  // Maintenance, expenses & attachments
  [/\bticket not found\b/i, 'Chamado de manutenção não encontrado.'],
  [
    /max(imum)?\s*(of\s*)?10\s*attachments?|attachment limit.*(reached|exceeded)|too many attachments/i,
    'Limite máximo de 10 anexos por chamado atingido.',
  ],
  [
    /(cannot|only).*(upload|add).*attachment.*(open|in_progress|closed|completed|cancell?ed)|ticket.*(closed|completed|cancell?ed).*attachment/i,
    'Este chamado está encerrado e não aceita novos anexos.',
  ],
  [
    /ticket.*already completed|cannot.*completed ticket/i,
    'Este chamado já foi concluído e não pode ser alterado ou excluído.',
  ],
  [/\bexpense not found\b/i, 'Despesa não encontrada.'],
  [/\battachment not found\b/i, 'Anexo não encontrado.'],
  [
    /file.*too large|payload too large|exceeds maximum.*size|max.*5\s*(mb|mib)/i,
    'O arquivo excede o tamanho máximo permitido (5 MB).',
  ],
  [
    /unsupported (media|file) type|invalid file type|mime type.*not allowed|magic[- ]?byte/i,
    'Tipo de arquivo não suportado. Envie JPG, PNG, WebP ou PDF.',
  ],

  // Generic entities, validation & infrastructure
  [/\buser not found\b/i, 'Usuário não encontrado.'],
  [/\borganization not found\b/i, 'Organização não encontrada.'],
  [
    /invalid status transition|cannot transition/i,
    'Transição de status não permitida para o estado atual.',
  ],
  [
    /one or more fields.*validation|validation failed|invalid request (body|payload)|malformed json|invalid json|unexpected eof|failed to decode|unknown field/i,
    'Alguns dados informados são inválidos. Revise os campos e tente novamente.',
  ],
  [
    /rate limit|too many requests/i,
    'Muitas tentativas em pouco tempo. Aguarde alguns instantes e tente novamente.',
  ],
  [
    /temporary timeout|service unavailable|temporarily unavailable|timed out|\btimeout\b/i,
    'Serviço temporariamente indisponível. Tente novamente em instantes.',
  ],
  [
    /internal server error|unexpected error/i,
    'Ocorreu uma falha inesperada no servidor. Tente novamente em instantes.',
  ],
  [/\b(resource|record) not found\b|^not found\.?$/i, 'O recurso solicitado não foi encontrado.'],
];

const FIELD_LABELS: Readonly<Record<string, string>> = {
  email: 'E-mail',
  password: 'Senha',
  current_password: 'Senha atual',
  new_password: 'Nova senha',
  temporary_password: 'Senha temporária',
  name: 'Nome',
  full_name: 'Nome completo',
  admin_name: 'Nome do administrador',
  organization_name: 'Nome da organização',
  document: 'Documento',
  document_type: 'Tipo de cadastro',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  phone: 'Telefone',
  role: 'Perfil de acesso',
  title: 'Título',
  description: 'Descrição',
  identifier: 'Identificador',
  area_sqm: 'Área (m²)',
  base_rent_cents: 'Aluguel base',
  rent_cents: 'Valor do aluguel',
  monthly_rent_cents: 'Aluguel mensal',
  amount_cents: 'Valor',
  paid_amount_cents: 'Valor pago',
  cost_cents: 'Custo',
  due_day: 'Dia de vencimento',
  due_date: 'Data de vencimento',
  start_date: 'Data de início',
  end_date: 'Data de término',
  terminated_at: 'Data de encerramento',
  reference_month: 'Mês de referência',
  zip_code: 'CEP',
  cep: 'CEP',
  street: 'Logradouro',
  number: 'Número',
  complement: 'Complemento',
  neighborhood: 'Bairro',
  city: 'Cidade',
  state: 'UF',
  api_key: 'Chave de API',
  provider: 'Provedor de pagamento',
  environment: 'Ambiente',
  billing_type: 'Forma de cobrança',
  default_billing_type: 'Forma de cobrança padrão',
  auto_issue_on_invoice_generation: 'Emissão automática de cobrança',
  asaas_notifications_enabled: 'Notificações nativas do Asaas',
  code: 'Código de autorização',
  payment_method: 'Forma de pagamento',
  priority: 'Prioridade',
  status: 'Status',
  category: 'Categoria',
  item_type: 'Tipo de item',
  readjustment_index: 'Índice de reajuste',
  guarantee_type: 'Tipo de garantia',
  property_id: 'Empreendimento',
  unit_id: 'Unidade',
  tenant_id: 'Inquilino',
  lease_id: 'Contrato',
  file: 'Arquivo',
  admin_whatsapp_phone: 'WhatsApp do administrador',
  whatsapp_enabled: 'Notificações por WhatsApp',
  admin_whatsapp_enabled: 'Alertas administrativos',
  due_reminder_first_days: 'Primeiro lembrete de vencimento',
  due_reminder_second_days: 'Segundo lembrete de vencimento',
  lease_readjustment_days_before: 'Antecedência do alerta de reajuste',
  lease_expiring_days_before: 'Antecedência do alerta de vencimento de contrato',
  whatsapp_notifications_enabled: 'Notificações por WhatsApp',
  event_type: 'Tipo de evento',
  recipient_type: 'Tipo de destinatário',
  estimated_value_cents: 'Valor estimado',
  effective_month: 'Competência de vigência',
  custom_rate_percent: 'Percentual de reajuste',
  allow_negative: 'Permitir redução',
  force: 'Confirmação de reajuste extraordinário',
  notify_tenant: 'Notificar inquilino',
  notes: 'Observações',
  from: 'Competência inicial',
  to: 'Competência final',
  year: 'Ano-calendário',
  months: 'Quantidade de meses',
  index: 'Índice econômico',
  format: 'Formato de exportação',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isLikelyPortuguese(text: string): boolean {
  return PORTUGUESE_HINT_REGEX.test(text);
}

function isLikelyEnglish(text: string): boolean {
  if (isLikelyPortuguese(text)) {
    return false;
  }
  return ENGLISH_HINT_REGEX.test(text);
}

function defaultTitleForStatus(status: number): string {
  switch (status) {
    case 0:
      return 'Sem conexão com o servidor';
    case 400:
      return 'Requisição inválida';
    case 401:
      return 'Sessão expirada ou credenciais inválidas';
    case 402:
      return 'Assinatura necessária';
    case 403:
      return 'Acesso negado';
    case 404:
      return 'Registro não encontrado';
    case 405:
      return 'Método não permitido';
    case 409:
      return 'Conflito de dados';
    case 413:
      return 'Arquivo ou conteúdo muito grande';
    case 415:
      return 'Tipo de arquivo não suportado';
    case 422:
      return 'Erro de validação';
    case 429:
      return 'Muitas solicitações';
    case 502:
      return 'Erro de comunicação com o servidor';
    case 503:
      return 'Serviço temporariamente indisponível';
    case 504:
      return 'Tempo limite de resposta esgotado';
    default:
      return status >= 500 ? 'Erro interno do servidor' : 'Erro na operação';
  }
}

function defaultDetailForStatus(status: number): string {
  switch (status) {
    case 0:
      return 'Não foi possível comunicar com a API. Verifique sua conexão e tente novamente.';
    case 400:
      return 'A requisição enviada contém dados inválidos. Revise as informações e tente novamente.';
    case 401:
      return 'Faça login novamente para continuar.';
    case 402:
      return 'Esta funcionalidade está disponível apenas para contas com assinatura ativa. Escolha um plano para liberar.';
    case 403:
      return 'Você não tem permissão para executar esta ação.';
    case 404:
      return 'O recurso solicitado não foi encontrado.';
    case 409:
      return 'A operação não pôde ser concluída devido a um conflito com os dados atuais.';
    case 413:
      return 'O arquivo ou conteúdo enviado excede o tamanho máximo permitido.';
    case 415:
      return 'O formato do arquivo enviado não é suportado.';
    case 422:
      return 'Alguns campos informados são inválidos. Revise os dados e tente novamente.';
    case 429:
      return 'Aguarde alguns instantes antes de tentar novamente.';
    case 503:
      return 'Serviço temporariamente indisponível. Tente novamente em instantes.';
    default:
      return status >= 500
        ? 'Ocorreu uma falha inesperada no servidor. Tente novamente em instantes.'
        : 'Revise os dados informados e tente novamente.';
  }
}

function translateTitle(rawTitle: string | undefined, status: number): string {
  const trimmed = rawTitle?.trim() ?? '';
  if (!trimmed) {
    return defaultTitleForStatus(status);
  }

  const mapped = TITLE_TRANSLATIONS[trimmed.toLowerCase()];
  if (mapped) {
    return mapped;
  }

  if (isLikelyPortuguese(trimmed)) {
    return trimmed;
  }

  if (isLikelyEnglish(trimmed)) {
    return defaultTitleForStatus(status);
  }

  return trimmed;
}

function translateDetail(rawDetail: string | undefined, status: number): string {
  const trimmed = rawDetail?.trim() ?? '';
  if (!trimmed) {
    return defaultDetailForStatus(status);
  }

  if (isLikelyPortuguese(trimmed)) {
    return trimmed;
  }

  for (const [pattern, replacement] of DETAIL_TRANSLATION_RULES) {
    const match = trimmed.match(pattern);
    if (match) {
      return typeof replacement === 'function' ? replacement(match) : replacement;
    }
  }

  const genericFieldTranslation = translateValidationFragment(trimmed, '');
  if (genericFieldTranslation) {
    return capitalizeFirst(genericFieldTranslation);
  }

  if (isLikelyEnglish(trimmed)) {
    return defaultDetailForStatus(status);
  }

  return trimmed;
}

function capitalizeFirst(value: string): string {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function resolveFieldLabel(field: string): string | null {
  const normalized = field
    .trim()
    .toLowerCase()
    .replace(/^body\./, '')
    .replace(/\[\d+\]/g, '');
  if (!normalized) {
    return null;
  }
  if (FIELD_LABELS[normalized]) {
    return FIELD_LABELS[normalized];
  }
  const lastSegment = normalized.split('.').pop() ?? '';
  return FIELD_LABELS[lastSegment] ?? null;
}

function translateValidationFragment(rawMessage: string, code: string): string | null {
  const normalizedCode = code.trim().toLowerCase();

  const minCharsMatch = rawMessage.match(
    /(?:at least|minimum(?: of)?|min(?:imum)? length(?: is| of)?)\s+(\d+)\s*char/i,
  );
  if (minCharsMatch) {
    return `deve ter pelo menos ${minCharsMatch[1]} caracteres.`;
  }

  const maxCharsMatch = rawMessage.match(
    /(?:at most|maximum(?: of)?|max(?:imum)? length(?: is| of)?|cannot exceed|exceeds?)\s+(\d+)\s*char/i,
  );
  if (maxCharsMatch) {
    return `deve ter no máximo ${maxCharsMatch[1]} caracteres.`;
  }

  const betweenMatch = rawMessage.match(/between\s+(\d+(?:[.,]\d+)?)\s+and\s+(\d+(?:[.,]\d+)?)/i);
  if (betweenMatch) {
    return `deve estar entre ${betweenMatch[1]} e ${betweenMatch[2]}.`;
  }

  const gtMatch = rawMessage.match(/greater than\s+(\d+(?:[.,]\d+)?)/i);
  if (gtMatch) {
    return `deve ser maior que ${gtMatch[1]}.`;
  }

  const gteMatch = rawMessage.match(
    /(?:at least|greater than or equal to|>=)\s+(\d+(?:[.,]\d+)?)/i,
  );
  if (gteMatch) {
    return `deve ser no mínimo ${gteMatch[1]}.`;
  }

  const lteMatch = rawMessage.match(/(?:at most|less than or equal to|<=)\s+(\d+(?:[.,]\d+)?)/i);
  if (lteMatch) {
    return `deve ser no máximo ${lteMatch[1]}.`;
  }

  if (
    normalizedCode === 'required' ||
    /\b(is required|cannot be empty|must not be empty|missing required|field is required)\b/i.test(
      rawMessage,
    )
  ) {
    return 'campo obrigatório.';
  }

  if (normalizedCode.includes('email') || /\bvalid email\b|\binvalid email\b/i.test(rawMessage)) {
    return 'informe um e-mail válido.';
  }

  if (normalizedCode.includes('cpf') || /\binvalid cpf\b/i.test(rawMessage)) {
    return 'CPF inválido.';
  }

  if (normalizedCode.includes('cnpj') || /\binvalid cnpj\b/i.test(rawMessage)) {
    return 'CNPJ inválido.';
  }

  if (normalizedCode.includes('document') || /\binvalid document\b/i.test(rawMessage)) {
    return 'documento inválido.';
  }

  if (
    normalizedCode === 'unique' ||
    normalizedCode === 'duplicate' ||
    /\b(already exists|already registered|already in use|must be unique|duplicate)\b/i.test(
      rawMessage,
    )
  ) {
    return 'este valor já está cadastrado.';
  }

  if (/\b(positive|greater than zero)\b/i.test(rawMessage) || normalizedCode === 'positive') {
    return 'deve ser maior que zero.';
  }

  if (
    normalizedCode === 'oneof' ||
    normalizedCode === 'invalid_enum' ||
    /\b(must be one of|invalid option|invalid value|unsupported value)\b/i.test(rawMessage)
  ) {
    return 'selecione uma opção válida.';
  }

  if (normalizedCode.includes('uuid') || /\binvalid uuid\b/i.test(rawMessage)) {
    return 'identificador inválido.';
  }

  if (
    normalizedCode.includes('date') ||
    /\b(invalid date|yyyy-mm-dd|rfc3339|must be a valid date)\b/i.test(rawMessage)
  ) {
    return 'informe uma data válida.';
  }

  if (normalizedCode.includes('url') || /\b(invalid url|valid url)\b/i.test(rawMessage)) {
    return 'informe uma URL válida.';
  }

  if (
    normalizedCode.includes('password') ||
    /uppercase.*lowercase|lowercase.*uppercase|weak password|letters? and (digits?|numbers?)/i.test(
      rawMessage,
    )
  ) {
    return 'a senha não atende aos requisitos mínimos de segurança.';
  }

  if (normalizedCode.includes('phone') || /\b(invalid phone|valid phone)\b/i.test(rawMessage)) {
    return 'informe um telefone válido.';
  }

  if (
    normalizedCode.includes('cep') ||
    normalizedCode.includes('zip') ||
    /\b(invalid zip|invalid postal|invalid cep)\b/i.test(rawMessage)
  ) {
    return 'informe um CEP válido.';
  }

  return null;
}

function translateFieldError(field: string, code: string, rawMessage?: string): string {
  const trimmed = rawMessage?.trim() ?? '';
  if (trimmed && isLikelyPortuguese(trimmed)) {
    return trimmed;
  }

  const label = resolveFieldLabel(field);

  // Check full domain rules first if rawMessage matches a specific sentence
  if (trimmed) {
    for (const [pattern, replacement] of DETAIL_TRANSLATION_RULES) {
      const match = trimmed.match(pattern);
      if (match) {
        return typeof replacement === 'function' ? replacement(match) : replacement;
      }
    }
  }

  const fragment = translateValidationFragment(trimmed, code);
  if (fragment) {
    if (label && !fragment.toLowerCase().includes(label.toLowerCase())) {
      return `${label}: ${fragment}`;
    }
    return capitalizeFirst(fragment);
  }

  if (!trimmed || isLikelyEnglish(trimmed)) {
    return label ? `${label}: valor inválido.` : 'Valor inválido.';
  }

  return trimmed;
}

function normalizeFieldErrors(payload: RawProblemPayload): ParsedFieldError[] {
  const fromErrors: ParsedFieldError[] = Array.isArray(payload.errors)
    ? payload.errors
        .filter((item): item is FieldError => isRecord(item) && typeof item['message'] === 'string')
        .map((item) => {
          const field = item.field ?? '';
          const code = item.code ?? 'invalid';
          return {
            field,
            code,
            message: translateFieldError(field, code, item.message),
          };
        })
    : [];

  if (fromErrors.length > 0) {
    return fromErrors;
  }

  if (Array.isArray(payload.invalid_params)) {
    return payload.invalid_params
      .filter((item): item is RawInvalidParam => isRecord(item))
      .map((item) => {
        const field = item.field ?? item.name ?? '';
        const code = item.code ?? 'invalid';
        return {
          field,
          code,
          message: translateFieldError(field, code, item.message ?? item.reason),
        };
      });
  }

  return [];
}

export function parseProblemDetail(error: unknown): ParsedProblemDetail {
  if (!(error instanceof HttpErrorResponse)) {
    return {
      status: 0,
      title: 'Erro inesperado',
      detail: 'Não foi possível concluir a operação.',
      fieldErrors: [],
    };
  }

  const status = error.status ?? 0;
  const body = isRecord(error.error) ? (error.error as RawProblemPayload) : null;

  const title = translateTitle(
    body && typeof body.title === 'string' ? body.title : undefined,
    status,
  );

  const detail = translateDetail(
    body && typeof body.detail === 'string' ? body.detail : undefined,
    status,
  );

  const type =
    body && typeof body.type === 'string' && body.type.trim().length > 0 ? body.type : undefined;

  const requestId =
    body && typeof body.request_id === 'string' && body.request_id.trim().length > 0
      ? body.request_id
      : undefined;

  const fieldErrors = body ? normalizeFieldErrors(body) : [];

  return {
    type,
    status,
    title,
    detail,
    requestId,
    fieldErrors,
  };
}

/**
 * Translates sanitized backend `last_error` strings from notification delivery
 * audit records into clear Brazilian Portuguese while keeping messages already
 * written in Portuguese intact.
 */
export function translateDeliveryError(rawError: string | null | undefined): string {
  const trimmed = rawError?.trim() ?? '';
  if (!trimmed) {
    return '';
  }

  if (isLikelyPortuguese(trimmed)) {
    return trimmed;
  }

  for (const [pattern, replacement] of DETAIL_TRANSLATION_RULES) {
    const match = trimmed.match(pattern);
    if (match) {
      return typeof replacement === 'function' ? replacement(match) : replacement;
    }
  }

  if (isLikelyEnglish(trimmed)) {
    return 'Falha no envio da mensagem pelo provedor de WhatsApp.';
  }

  return trimmed;
}

const MAX_BLOB_ERROR_BYTES = 65_536;

/**
 * Unwraps an `HttpErrorResponse` whose `error` payload is an RFC 7807 JSON `Blob`
 * (produced by `HttpClient` requests using `responseType: 'blob'`).
 */
export async function unwrapBlobHttpError(error: unknown): Promise<unknown> {
  if (!(error instanceof HttpErrorResponse) || !(error.error instanceof Blob)) {
    return error;
  }

  const blob = error.error;
  if (blob.size === 0 || blob.size > MAX_BLOB_ERROR_BYTES) {
    return error;
  }

  try {
    const text = await blob.text();
    const parsed: unknown = JSON.parse(text);
    if (isRecord(parsed)) {
      return new HttpErrorResponse({
        error: parsed,
        headers: error.headers,
        status: error.status,
        statusText: error.statusText,
        url: error.url ?? undefined,
      });
    }
  } catch {
    // Non-JSON error blob; fall back to HTTP status mapping.
  }

  return error;
}

/**
 * Parses an HTTP error (including Blob error payloads from PDF/CSV endpoints)
 * into a localized `ParsedProblemDetail`.
 */
export async function parseBlobProblemDetail(error: unknown): Promise<ParsedProblemDetail> {
  const unwrapped = await unwrapBlobHttpError(error);
  return parseProblemDetail(unwrapped);
}
