/**
 * Idempotence des commandes (voir docs/adr/0001-idempotence.md).
 *
 * Chaque commande porte une clé choisie par le client. Dans la MÊME transaction
 * que le changement métier :
 *   1. si la clé est connue avec la même commande → on rejoue la réponse mémorisée;
 *   2. si la clé est connue avec une autre commande → IdempotencyConflictError;
 *   3. sinon on applique le changement puis on mémorise la réponse.
 * Une commande qui échoue n'est pas mémorisée : le client peut la réessayer
 * avec la même clé.
 */
import { ValidationError } from '../domain/errors';
import { IdempotencyConflictError } from './errors';
import type { Clock, TransactionContext } from './ports';

export interface CommandResult<T> {
  readonly value: T;
  /** true si la commande avait déjà été appliquée et que la réponse est rejouée. */
  readonly replayed: boolean;
}

export const IDEMPOTENCY_KEY_MAX_LENGTH = 200;

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/** Empreinte de la commande : opération + auteur + contenu. */
export function fingerprint(operation: string, actorId: string, payload: unknown): string {
  return stableStringify({ operation, actorId, payload });
}

export function validateIdempotencyKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length === 0 || trimmed.length > IDEMPOTENCY_KEY_MAX_LENGTH) {
    throw new ValidationError(
      `La clé d'idempotence est obligatoire (1 à ${IDEMPOTENCY_KEY_MAX_LENGTH} caractères).`,
      'idempotencyKey',
    );
  }
  return trimmed;
}

export async function runIdempotent<T>(
  tx: TransactionContext,
  clock: Clock,
  key: string,
  commandFingerprint: string,
  apply: () => Promise<T>,
): Promise<CommandResult<T>> {
  const existing = await tx.idempotency.get(key);
  if (existing !== null) {
    if (existing.fingerprint !== commandFingerprint) {
      throw new IdempotencyConflictError(key);
    }
    return { value: existing.response as T, replayed: true };
  }

  const value = await apply();
  await tx.idempotency.put({
    key,
    fingerprint: commandFingerprint,
    response: value,
    createdAt: clock.now(),
  });
  return { value, replayed: false };
}
