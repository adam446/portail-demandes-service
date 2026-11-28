import type { Actor } from '../../domain/actor';
import { authorize, canViewRequest } from '../authorization';
import { NotFoundError } from '../errors';
import type { RequestRepository } from '../ports';
import { toRequestView, type RequestView } from '../views';

/** Cas d'utilisation 2 : consulter une demande par son identifiant. */
export class GetRequest {
  constructor(private readonly requests: RequestRepository) {}

  async execute(actor: Actor, requestId: string): Promise<RequestView> {
    const request = await this.requests.get(requestId);
    if (request === null) {
      throw new NotFoundError('Demande', requestId);
    }
    authorize(canViewRequest(actor, request), "Vous n'avez pas accès à cette demande.");
    return toRequestView(request, actor);
  }
}
