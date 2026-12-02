import { HttpErrorResponse } from '@angular/common/http';
import { parseProblemDetail } from './problem-detail.util';

describe('parseProblemDetail', () => {
  it('translates English Conflict title and duplicate email detail to Portuguese', () => {
    const error = new HttpErrorResponse({
      status: 409,
      statusText: 'Conflict',
      error: {
        type: 'https://kitmanager.local/errors/conflict',
        title: 'Conflict',
        status: 409,
        detail: 'a user with this email address is already registered',
      },
    });

    const parsed = parseProblemDetail(error);

    expect(parsed.status).toBe(409);
    expect(parsed.title).toBe('Conflito de dados');
    expect(parsed.detail).toBe('Já existe um usuário cadastrado com este e-mail.');
  });

  it('translates standard HTTP English titles and known domain details', () => {
    const passwordChangeErr = new HttpErrorResponse({
      status: 403,
      error: {
        type: 'https://kitmanager.local/errors/password-change-required',
        title: 'Password Change Required',
        status: 403,
        detail: 'You must change your temporary password before accessing the portal.',
      },
    });

    const parsedPasswordChange = parseProblemDetail(passwordChangeErr);
    expect(parsedPasswordChange.title).toBe('Alteração de senha obrigatória');
    expect(parsedPasswordChange.detail).toBe(
      'Você precisa alterar sua senha temporária antes de acessar o portal.'
    );
    expect(parsedPasswordChange.type).toBe(
      'https://kitmanager.local/errors/password-change-required'
    );

    const unavailableErr = new HttpErrorResponse({
      status: 503,
      error: {
        title: 'Service Unavailable',
        status: 503,
        detail: 'Temporary timeout',
      },
    });

    const parsedUnavailable = parseProblemDetail(unavailableErr);
    expect(parsedUnavailable.title).toBe('Serviço temporariamente indisponível');
    expect(parsedUnavailable.detail).toBe(
      'Serviço temporariamente indisponível. Tente novamente em instantes.'
    );
  });

  it('translates English 422 field validation errors and maps field labels', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: {
        title: 'Validation Failed',
        status: 422,
        detail: 'One or more fields failed validation',
        errors: [
          { field: 'email', code: 'invalid_email', message: 'must be a valid email address' },
          { field: 'password', code: 'min_length', message: 'must be at least 8 characters' },
          { field: 'full_name', code: 'required', message: 'is required' },
          { field: 'cpf', code: 'invalid_cpf', message: 'invalid cpf' },
        ],
      },
    });

    const parsed = parseProblemDetail(error);

    expect(parsed.title).toBe('Erro de validação');
    expect(parsed.detail).toBe(
      'Alguns dados informados são inválidos. Revise os campos e tente novamente.'
    );
    expect(parsed.fieldErrors.map((fe) => fe.message)).toEqual([
      'Informe um e-mail válido.',
      'Senha: deve ter pelo menos 8 caracteres.',
      'Nome completo: campo obrigatório.',
      'CPF inválido. Verifique os dígitos informados.',
    ]);
  });

  it('falls back to Portuguese status messages for unrecognized English titles and details', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        title: 'Unexpected Custom Error',
        status: 400,
        detail: 'The request payload could not be processed with the given parameters.',
      },
    });

    const parsed = parseProblemDetail(error);

    expect(parsed.title).toBe('Requisição inválida');
    expect(parsed.detail).toBe(
      'A requisição enviada contém dados inválidos. Revise as informações e tente novamente.'
    );
  });

  it('preserves messages that are already in Portuguese', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: {
        title: 'Pagamento indisponível',
        status: 422,
        detail: 'O pagamento online via Pix/Boleto não está habilitado.',
        errors: [
          { field: 'due_day', code: 'range', message: 'O dia de vencimento deve estar entre 1 e 28.' },
        ],
      },
    });

    const parsed = parseProblemDetail(error);

    expect(parsed.title).toBe('Pagamento indisponível');
    expect(parsed.detail).toBe('O pagamento online via Pix/Boleto não está habilitado.');
    expect(parsed.fieldErrors[0]?.message).toBe('O dia de vencimento deve estar entre 1 e 28.');
  });

  it('handles non-HttpErrorResponse and network status 0 cleanly in Portuguese', () => {
    const unknownParsed = parseProblemDetail(new Error('Network failure'));
    expect(unknownParsed.title).toBe('Erro inesperado');
    expect(unknownParsed.detail).toBe('Não foi possível concluir a operação.');

    const offlineParsed = parseProblemDetail(new HttpErrorResponse({ status: 0 }));
    expect(offlineParsed.title).toBe('Sem conexão com o servidor');
    expect(offlineParsed.detail).toBe(
      'Não foi possível comunicar com a API. Verifique sua conexão e tente novamente.'
    );
  });
});
