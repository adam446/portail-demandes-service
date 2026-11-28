/**
 * Traduction des erreurs du coeur en réponses HTTP (contrat public, voir docs/contrats.md).
 * C'est le seul endroit qui connaît les codes HTTP.
 */
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import {
  ApplicationError,
  DependencyUnavailableError,
  ForbiddenError,
  IdempotencyConflictError,
  NotFoundError,
  UnauthenticatedError,
} from '../../application/errors';
import {
  DomainError,
  InvalidTransitionError,
  RequestClosedError,
  ValidationError,
} from '../../domain/errors';

export interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export class MissingIdempotencyKeyError extends Error {
  readonly code = 'IDEMPOTENCY_KEY_REQUIRED';
}

function toHttp(error: unknown): { status: number; body: ErrorBody } {
  if (error instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: {
          code: 'INVALID_INPUT',
          message: 'Les données envoyées ne respectent pas le contrat.',
          details: error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        },
      },
    };
  }
  if (error instanceof MissingIdempotencyKeyError) {
    return { status: 400, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof ValidationError) {
    return {
      status: 400,
      body: {
        error: { code: error.code, message: error.message, details: { field: error.field } },
      },
    };
  }
  if (error instanceof UnauthenticatedError) {
    return { status: 401, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof ForbiddenError) {
    return { status: 403, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof NotFoundError) {
    return { status: 404, body: { error: { code: error.code, message: error.message } } };
  }
  if (
    error instanceof InvalidTransitionError ||
    error instanceof RequestClosedError ||
    error instanceof IdempotencyConflictError
  ) {
    return { status: 409, body: { error: { code: error.code, message: error.message } } };
  }
  if (error instanceof DependencyUnavailableError) {
    return {
      status: 503,
      body: {
        error: {
          code: error.code,
          message: `${error.message} Aucune modification n'a été appliquée ; réessayez avec la même clé d'idempotence.`,
        },
      },
    };
  }
  if (error instanceof DomainError || error instanceof ApplicationError) {
    return { status: 400, body: { error: { code: error.code, message: error.message } } };
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === 'entity.parse.failed'
  ) {
    return {
      status: 400,
      body: {
        error: {
          code: 'INVALID_JSON',
          message: 'Le corps de la requête n’est pas du JSON valide.',
        },
      },
    };
  }
  return {
    status: 500,
    body: { error: { code: 'INTERNAL_ERROR', message: 'Erreur interne inattendue.' } },
  };
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const { status, body } = toHttp(error);
  if (status === 503) {
    res.setHeader('Retry-After', '5');
  }
  if (status === 500) {
    console.error(error);
  }
  res.status(status).json(body);
};
