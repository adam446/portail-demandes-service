import type { Actor } from '../../domain/actor';
import type { RequestFilter, RequestRepository } from '../ports';
import { toRequestView, type RequestView } from '../views';

/**
 * Cas d'utilisation 3 : lister les demandes selon un filtre.
 * Un employé ne reçoit que ses propres demandes, quel que soit le filtre envoyé.
 */
export class ListRequests {
  constructor(private readonly requests: RequestRepository) {}

  async execute(actor: Actor, filter: RequestFilter): Promise<RequestView[]> {
    const effectiveFilter: RequestFilter =
      actor.role === 'EMPLOYEE' ? { ...filter, requesterId: actor.id } : filter;
    const requests = await this.requests.list(effectiveFilter);
    return requests.map((request) => toRequestView(request, actor));
  }
}
