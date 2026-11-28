import type { TransactionContext, UnitOfWork } from '../../../application/ports';
import type { InMemoryDatabase, Tables } from './in-memory-database';
import { InMemoryIdempotencyStore } from './in-memory-idempotency-store';
import { InMemoryRequestRepository } from './in-memory-request-repository';

/**
 * Frontière de transaction en mémoire :
 * - les transactions passent une à la fois (file d'attente), donc deux envois
 *   simultanés de la même commande ne peuvent pas s'appliquer tous les deux;
 * - le travail se fait sur une copie des tables;
 * - la copie remplace les tables seulement si tout a réussi (commit),
 *   sinon elle est jetée (rollback).
 * Avec PostgreSQL, ce serait BEGIN / COMMIT / ROLLBACK.
 */
export class InMemoryUnitOfWork implements UnitOfWork {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly db: InMemoryDatabase) {}

  run<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T> {
    const result = this.queue.then(() => this.runNow(work));
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async runNow<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T> {
    const draft: Tables = {
      requests: new Map(this.db.tables.requests),
      idempotency: new Map(this.db.tables.idempotency),
    };
    const tx: TransactionContext = {
      requests: new InMemoryRequestRepository(this.db, () => draft),
      idempotency: new InMemoryIdempotencyStore(this.db, () => draft),
    };
    const value = await work(tx);
    this.db.tables = draft; // commit
    return value;
  }
}
