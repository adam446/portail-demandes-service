import type { Actor } from '../../domain/actor';
import { ValidationError } from '../../domain/errors';
import { assignServiceRequest } from '../../domain/service-request';
import { authorize, canAssign } from '../authorization';
import { NotFoundError } from '../errors';
import {
  fingerprint,
  runIdempotent,
  validateIdempotencyKey,
  type CommandResult,
} from '../idempotency';
import type { ActorDirectory, Clock, UnitOfWork } from '../ports';
import { toRequestView, type RequestView } from '../views';

export interface AssignRequestCommand {
  requestId: string;
  agentId: string;
  idempotencyKey: string;
}

/** Cas d'utilisation 4 : affecter une demande à un agent. */
export class AssignRequest {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly directory: ActorDirectory,
    private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, command: AssignRequestCommand): Promise<CommandResult<RequestView>> {
    authorize(canAssign(actor), 'Seul un superviseur peut affecter une demande.');
    const key = validateIdempotencyKey(command.idempotencyKey);
    const print = fingerprint('assign-request', actor.id, {
      requestId: command.requestId,
      agentId: command.agentId,
    });

    return this.uow.run((tx) =>
      runIdempotent(tx, this.clock, key, print, async () => {
        const request = await tx.requests.get(command.requestId);
        if (request === null) {
          throw new NotFoundError('Demande', command.requestId);
        }
        const agent = await this.directory.findById(command.agentId);
        if (agent === null || agent.role !== 'AGENT') {
          throw new ValidationError(`${command.agentId} n'est pas un agent connu.`, 'agentId');
        }
        const updated = assignServiceRequest(request, agent.id, this.clock.now());
        await tx.requests.save(updated);
        return toRequestView(updated, actor);
      }),
    );
  }
}
