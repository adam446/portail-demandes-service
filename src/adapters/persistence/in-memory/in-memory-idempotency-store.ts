import type { IdempotencyRecord, IdempotencyStore } from '../../../application/ports';
import type { InMemoryDatabase, Tables } from './in-memory-database';

export class InMemoryIdempotencyStore implements IdempotencyStore {
  constructor(
    private readonly db: InMemoryDatabase,
    private readonly tables: () => Tables = () => db.tables,
  ) {}

  async get(key: string): Promise<IdempotencyRecord | null> {
    await this.db.access('read');
    return this.tables().idempotency.get(key) ?? null;
  }

  async put(record: IdempotencyRecord): Promise<void> {
    await this.db.access('write-idempotency');
    this.tables().idempotency.set(record.key, record);
  }
}
