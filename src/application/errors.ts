/**
 * Erreurs applicatives : elles concernent la coordination (identité, droits,
 * existence, dépendances), pas une règle métier de la demande elle-même.
 */
export abstract class ApplicationError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** L'appelant n'est pas identifié (utilisateur inconnu). */
export class UnauthenticatedError extends ApplicationError {
  readonly code = 'UNAUTHENTICATED';
}

/** L'appelant est identifié mais n'a pas le droit de faire cette opération. */
export class ForbiddenError extends ApplicationError {
  readonly code = 'FORBIDDEN';
}

/** La ressource demandée n'existe pas. */
export class NotFoundError extends ApplicationError {
  readonly code = 'NOT_FOUND';

  constructor(
    readonly resource: string,
    readonly id: string,
  ) {
    super(`${resource} ${id} introuvable.`);
  }
}

/** La même clé d'idempotence a été réutilisée pour une commande différente. */
export class IdempotencyConflictError extends ApplicationError {
  readonly code = 'IDEMPOTENCY_KEY_REUSED';

  constructor(readonly key: string) {
    super(`La clé d'idempotence « ${key} » a déjà servi pour une commande différente.`);
  }
}

/**
 * Une dépendance (stockage, service externe) ne répond pas.
 * Contrat des ports : tout adaptateur qui ne peut pas joindre sa technologie
 * lève cette erreur, jamais une erreur propre à la technologie.
 */
export class DependencyUnavailableError extends ApplicationError {
  readonly code = 'DEPENDENCY_UNAVAILABLE';

  constructor(
    readonly dependency: string,
    options?: { cause?: unknown },
  ) {
    super(`Le service « ${dependency} » est temporairement indisponible.`);
    if (options?.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}
