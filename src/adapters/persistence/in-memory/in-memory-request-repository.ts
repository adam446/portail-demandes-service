import type { RequestFilter, RequestRepository } from '../../../application/ports';
import type { ServiceRequest } from '../../../domain/service-request';
import type { InMemoryDatabase, Tables } from './in-memory-database';

/**
 * Adaptateur de persistance : implémente le port RequestRepository avec une Map.
 * Un adaptateur SQLite/PostgreSQL implémenterait la même interface sans que
 * le domaine ni les cas d'utilisation ne changent.
 */
export class InMemoryRequestRepository implements RequestRepository {
  constructor(
    private readonly db: InMemoryDatabase,
    /** Tables à utiliser : celles de la base, ou la copie d'une transaction. */
    private readonly tables: () => Tables = () => db.tables,
  ) {}

  async get(id: string): Promise<ServiceRequest | null> {
    await this.db.access('read');
    return this.tables().requests.get(id) ?? null;
  }

  async save(request: ServiceRequest): Promise<void> {
    await this.db.access('write-request');
    this.tables().requests.set(request.id, request);
  }

  async list(filter: RequestFilter): Promise<ServiceRequest[]> {
    await this.db.access('read');
    return [...this.tables().requests.values()]
      .filter(
        (r) =>
          (filter.status === undefined || r.status === filter.status) &&
          (filter.category === undefined || r.category === filter.category) &&
          (filter.assigneeId === undefined || r.assigneeId === filter.assigneeId) &&
          (filter.requesterId === undefined || r.requesterId === filter.requesterId),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}
