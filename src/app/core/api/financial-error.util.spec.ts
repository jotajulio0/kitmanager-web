import { HttpErrorResponse } from '@angular/common/http';
import {
  mapFinancialError,
  mapFinancialErrorAsync,
  translateSyncSeriesError,
} from './financial-error.util';

const RAW_ENGLISH_LEAK_REGEX =
  /\b(forbidden|unauthorized|not found|already ended|already readjusted|insufficient|rate limit|bad gateway|service unavailable|cannot exceed|custom_rate|effective_month|allow_negative)\b/i;

function makeError(status: number, body: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('financial-error.util (pt-BR RFC 7807 mapper)', () => {
  it('maps offline status 0 cleanly in pt-BR', () => {
    const mapped = mapFinancialError(makeError(0, null), 'reports');
    expect(mapped.kind).toBe('offline');
    expect(mapped.detail).toBe(
      'Não foi possível conectar ao servidor. Verifique sua conexão com a internet.',
    );
  });

  it('maps 403 Forbidden cleanly in pt-BR', () => {
    const mapped = mapFinancialError(
      makeError(403, { title: 'Forbidden', detail: 'Requires ADMIN role' }),
      'economic-indices',
    );
    expect(mapped.kind).toBe('forbidden');
    expect(mapped.detail).toBe('Você não tem permissão para realizar esta ação.');
  });

  it('maps 404 Not Found for property, lease, or readjustment cleanly in pt-BR', () => {
    for (const detail of ['property not found', 'lease not found', 'readjustment not found']) {
      const mapped = mapFinancialError(makeError(404, { title: 'Not Found', detail }), 'reports');
      expect(mapped.kind).toBe('not_found');
      expect(mapped.detail).toBe('Registro não encontrado ou indisponível para sua organização.');
    }
  });

  it('distinguishes 409 ended lease vs 409 recent readjustment (<11 months)', () => {
    const ended = mapFinancialError(
      makeError(409, { title: 'Conflict', detail: 'Lease is already ended' }),
      'readjustment',
    );
    expect(ended.kind).toBe('lease_not_active');
    expect(ended.detail).toBe('Apenas contratos ativos podem receber reajuste.');

    const recent = mapFinancialError(
      makeError(409, {
        title: 'Conflict',
        detail: 'Lease was already readjusted within the last 11 months',
      }),
      'readjustment',
    );
    expect(recent.kind).toBe('recent_readjustment');
    expect(recent.detail).toBe(
      'Este contrato já foi reajustado nos últimos 11 meses. Marque a opção para confirmar um reajuste extraordinário.',
    );
  });

  it('maps all Phase 5 422 business validation errors without English leakage', () => {
    const cases: Array<{
      detail: string;
      expectedKind: string;
      expectedDetail: string;
      context: 'readjustment' | 'reports';
    }> = [
      {
        detail: 'Date range cannot exceed 24 months',
        expectedKind: 'range_too_large',
        expectedDetail: 'O período selecionado não pode ultrapassar 24 meses.',
        context: 'reports',
      },
      {
        detail: 'Invalid year: must be between 2000 and 2100',
        expectedKind: 'invalid_period_or_year',
        expectedDetail: 'Informe um período ou ano válido (entre 2000 e 2100).',
        context: 'reports',
      },
      {
        detail: 'effective_month is too far ahead or before lease start',
        expectedKind: 'invalid_effective_month',
        expectedDetail:
          'A competência de vigência informada é inválida. Selecione uma competência válida até o próximo mês de faturamento.',
        context: 'readjustment',
      },
      {
        detail: 'FIXED lease requires custom_rate_percent',
        expectedKind: 'fixed_requires_custom_rate',
        expectedDetail:
          'Contratos com índice Fixo exigem informar manualmente o percentual de reajuste.',
        context: 'readjustment',
      },
      {
        detail: 'Negative custom_rate_percent requires allow_negative=true',
        expectedKind: 'invalid_custom_rate',
        expectedDetail:
          'Percentual de reajuste inválido. Para aplicar redução (taxa negativa), marque explicitamente a opção de permitir redução.',
        context: 'readjustment',
      },
      {
        detail: 'Insufficient index data: need 12 months of IPCA observations',
        expectedKind: 'insufficient_index_data',
        expectedDetail:
          'Ainda não há 12 meses completos do índice oficial sincronizados para este período. Sincronize os índices do Banco Central ou informe uma taxa manual.',
        context: 'readjustment',
      },
    ];

    for (const c of cases) {
      const mapped = mapFinancialError(
        makeError(422, { title: 'Unprocessable Entity', detail: c.detail }),
        c.context,
      );
      expect(mapped.kind).toBe(c.expectedKind);
      expect(mapped.detail).toBe(c.expectedDetail);
      expect(mapped.detail).not.toMatch(RAW_ENGLISH_LEAK_REGEX);
      expect(mapped.title).not.toMatch(RAW_ENGLISH_LEAK_REGEX);
    }
  });

  it('maps 429 sync rate limit and 502/503 BCB upstream unavailability in pt-BR', () => {
    const limited = mapFinancialError(
      makeError(429, { title: 'Too Many Requests', detail: 'Rate limit exceeded for BCB sync' }),
      'economic-indices',
    );
    expect(limited.kind).toBe('sync_rate_limited');
    expect(limited.detail).toBe(
      'Muitas tentativas de sincronização com o Banco Central. Aguarde um minuto e tente novamente.',
    );

    for (const status of [502, 503]) {
      const unavailable = mapFinancialError(
        makeError(status, { title: 'Bad Gateway', detail: 'BCB SGS upstream unreachable' }),
        'economic-indices',
      );
      expect(unavailable.kind).toBe('bcb_unavailable');
      expect(unavailable.detail).toBe(
        'O serviço do Banco Central está temporariamente indisponível. Tente novamente em instantes.',
      );
    }
  });

  it('decodes RFC 7807 JSON error Blobs from PDF/CSV download endpoints cleanly', async () => {
    const jsonBlob = new Blob(
      [
        JSON.stringify({
          title: 'Unprocessable Entity',
          detail: 'Date range cannot exceed 24 months',
        }),
      ],
      { type: 'application/problem+json' },
    );
    const mapped = await mapFinancialErrorAsync(makeError(422, jsonBlob), 'export');
    expect(mapped.kind).toBe('range_too_large');
    expect(mapped.detail).toBe('O período selecionado não pode ultrapassar 24 meses.');
  });

  it('translates partial sync series errors without leaking raw English', () => {
    expect(translateSyncSeriesError('context deadline exceeded (timeout)')).toContain(
      'Tempo limite excedido',
    );
    expect(translateSyncSeriesError('BCB upstream 503 unavailable')).toContain(
      'temporariamente indisponível',
    );
    expect(translateSyncSeriesError('unexpected xml parse error')).not.toMatch(
      /unexpected|parse|error/i,
    );
  });
});
