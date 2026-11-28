import { DependencyUnavailableError } from '../../../application/errors';
import type { IdempotencyRecord } from '../../../application/ports';
import type { ServiceRequest } from '../../../domain/service-request';

/**
 * Pannes simulables pour les tests et la démonstration :
 * - unavailable : le stockage ne répond plus du tout;
 * - idempotency-write : la demande s'écrit, puis l'écriture de la clé échoue
 *   (sert à prouver que la transaction annule tout).
 */
export type FailureMode = 'none' | 'unavailable' | 'idempotency-write';

export interface Tables {
  requests: Map<string, ServiceRequest>;
  idempotency: Map<string, IdempotencyRecord>;
}

/**
 * « Base de données » en mémoire. Tables privées du module service-requests :
 * aucun autre module n'y accède directement.
 */
export class InMemoryDatabase {
  tables: Tables = { requests: new Map(), idempotency: new Map() };
  failureMode: FailureMode = 'none';

  constructor(private readonly options: { latencyMs?: number } = {}) {}

  /** Appelé par chaque opération : simule latence et panne. */
  async access(operation: 'read' | 'write-request' | 'write-idempotency'): Promise<void> {
    const latency = this.options.latencyMs ?? 0;
    if (latency > 0) {
      await new Promise((resolve) => setTimeout(resolve, latency));
    }
    if (
      this.failureMode === 'unavailable' ||
      (this.failureMode === 'idempotency-write' && operation === 'write-idempotency')
    ) {
      throw new DependencyUnavailableError('persistance');
    }
  }
}
