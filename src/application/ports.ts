/**
 * Ports : ce dont l'application a besoin, décrit sans technologie.
 * Les adaptateurs (mémoire, SQL, HTTP…) implémentent ces interfaces.
 * Les dépendances pointent donc des adaptateurs vers le coeur.
 *
 * Contrat commun : en cas de dépendance injoignable, une implémentation lève
 * DependencyUnavailableError (voir errors.ts).
 */
import type { Actor } from '../domain/actor';
import type { Category, ServiceRequest, Status } from '../domain/service-request';

export interface RequestFilter {
  status?: Status;
  category?: Category;
  assigneeId?: string;
  requesterId?: string;
}

/** Port de sortie : persistance des demandes (propriété du module service-requests). */
export interface RequestRepository {
  get(id: string): Promise<ServiceRequest | null>;
  save(request: ServiceRequest): Promise<void>;
  list(filter: RequestFilter): Promise<ServiceRequest[]>;
}

/** Résultat mémorisé d'une commande, pour la rejouer si elle est reçue de nouveau. */
export interface IdempotencyRecord {
  readonly key: string;
  readonly fingerprint: string;
  readonly response: unknown;
  readonly createdAt: Date;
}

/** Port de sortie : mémoire des commandes déjà appliquées. */
export interface IdempotencyStore {
  get(key: string): Promise<IdempotencyRecord | null>;
  put(record: IdempotencyRecord): Promise<void>;
}

/** Dépôts accessibles à l'intérieur d'une transaction. */
export interface TransactionContext {
  readonly requests: RequestRepository;
  readonly idempotency: IdempotencyStore;
}

/**
 * Port de sortie : frontière de transaction.
 * Tout ce qui est écrit dans `work` est validé ensemble, ou pas du tout si
 * `work` lève une erreur. Les transactions s'exécutent l'une après l'autre.
 */
export interface UnitOfWork {
  run<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T>;
}

/** Port de sortie : annuaire des utilisateurs (identité et rôle). */
export interface ActorDirectory {
  findById(id: string): Promise<Actor | null>;
  list(): Promise<Actor[]>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(prefix: 'REQ' | 'NOTE'): string;
}
