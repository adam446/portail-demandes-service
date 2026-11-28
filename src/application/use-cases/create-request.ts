import type { Actor } from '../../domain/actor';
import { createServiceRequest, type Category } from '../../domain/service-request';
import { authorize, canCreateRequest } from '../authorization';
import {
  fingerprint,
  runIdempotent,
  validateIdempotencyKey,
  type CommandResult,
} from '../idempotency';
import type { Clock, IdGenerator, UnitOfWork } from '../ports';
import { toRequestView, type RequestView } from '../views';

export interface CreateRequestCommand {
  title: string;
  description: string;
  category: Category;
  idempotencyKey: string;
}

/** Cas d'utilisation 1 : créer une demande. */
export class CreateRequest {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(actor: Actor, command: CreateRequestCommand): Promise<CommandResult<RequestView>> {
    authorize(canCreateRequest(actor), "Vous n'avez pas le droit de créer une demande.");
    const key = validateIdempotencyKey(command.idempotencyKey);
    const print = fingerprint('create-request', actor.id, {
      title: command.title,
      description: command.description,
      category: command.category,
    });

    return this.uow.run((tx) =>
      runIdempotent(tx, this.clock, key, print, async () => {
        const request = createServiceRequest({
          id: this.ids.next('REQ'),
          title: command.title,
          description: command.description,
          category: command.category,
          requesterId: actor.id,
          now: this.clock.now(),
        });
        await tx.requests.save(request);
        return toRequestView(request, actor);
      }),
    );
  }
}
