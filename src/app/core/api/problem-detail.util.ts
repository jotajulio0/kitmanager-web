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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeFieldErrors(payload: RawProblemPayload): ParsedFieldError[] {
  const fromErrors: ParsedFieldError[] = Array.isArray(payload.errors)
    ? payload.errors
        .filter((item): item is FieldError => isRecord(item) && typeof item['message'] === 'string')
        .map((item) => ({
          field: item.field ?? '',
          code: item.code ?? 'invalid',
          message: item.message,
        }))
    : [];

  if (fromErrors.length > 0) {
    return fromErrors;
  }

  if (Array.isArray(payload.invalid_params)) {
    return payload.invalid_params
      .filter((item): item is RawInvalidParam => isRecord(item))
      .map((item) => ({
        field: item.field ?? item.name ?? '',
        code: item.code ?? 'invalid',
        message: item.message ?? item.reason ?? 'Valor inválido.',
      }));
  }

  return [];
}

function defaultTitleForStatus(status: number): string {
  switch (status) {
    case 0:
      return 'Sem conexão com o servidor';
    case 400:
      return 'Requisição inválida';
    case 401:
      return 'Sessão expirada ou credenciais inválidas';
    case 403:
      return 'Acesso negado';
    case 404:
      return 'Registro não encontrado';
    case 409:
      return 'Conflito de dados';
    case 413:
      return 'Arquivo ou conteúdo muito grande';
    case 422:
      return 'Erro de validação';
    case 429:
      return 'Muitas solicitações';
    default:
      return status >= 500 ? 'Erro interno do servidor' : 'Erro na operação';
  }
}

function defaultDetailForStatus(status: number): string {
  switch (status) {
    case 0:
      return 'Não foi possível comunicar com a API. Verifique sua conexão e tente novamente.';
    case 401:
      return 'Faça login novamente para continuar.';
    case 403:
      return 'Você não tem permissão para executar esta ação.';
    case 404:
      return 'O recurso solicitado não foi encontrado.';
    case 429:
      return 'Aguarde alguns instantes antes de tentar novamente.';
    default:
      return status >= 500
        ? 'Ocorreu uma falha inesperada no servidor. Tente novamente em instantes.'
        : 'Revise os dados informados e tente novamente.';
  }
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

  const title =
    body && typeof body.title === 'string' && body.title.trim().length > 0
      ? body.title
      : defaultTitleForStatus(status);

  const detail =
    body && typeof body.detail === 'string' && body.detail.trim().length > 0
      ? body.detail
      : defaultDetailForStatus(status);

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
