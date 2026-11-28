/**
 * Erreurs métier. Elles décrivent une règle violée, jamais un détail technique
 * (pas de code HTTP ici : c'est l'adaptateur HTTP qui les traduit).
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Une donnée ne respecte pas une règle métier (ex. titre vide). */
export class ValidationError extends DomainError {
  readonly code = 'VALIDATION_ERROR';

  constructor(
    message: string,
    readonly field: string,
  ) {
    super(message);
  }
}

/** La transition d'état demandée n'est pas permise par la machine d'états. */
export class InvalidTransitionError extends DomainError {
  readonly code = 'INVALID_TRANSITION';

  constructor(
    readonly from: string,
    readonly to: string,
    reason: string,
  ) {
    super(`Transition ${from} → ${to} interdite : ${reason}`);
  }
}

/** Une demande CLOSED est définitive : plus aucune modification. */
export class RequestClosedError extends DomainError {
  readonly code = 'REQUEST_CLOSED';

  constructor(readonly requestId: string) {
    super(`La demande ${requestId} est fermée et ne peut plus être modifiée.`);
  }
}
