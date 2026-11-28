import type { Clock, IdGenerator } from '../application/ports';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** Identifiants lisibles : REQ-1001, REQ-1002… / NOTE-1, NOTE-2… */
export class SequentialIdGenerator implements IdGenerator {
  private readonly counters = { REQ: 1000, NOTE: 0 };

  next(prefix: 'REQ' | 'NOTE'): string {
    this.counters[prefix] += 1;
    return `${prefix}-${this.counters[prefix]}`;
  }
}
