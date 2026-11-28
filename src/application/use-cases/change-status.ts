import type { Actor } from '../../domain/actor';
import { changeServiceRequestStatus, type Status } from '../../domain/service-request';
import { authorize, canChangeStatus } from '../authorization';
import { NotFoundError } from '../errors';
import {
  fingerprint,
  runIdempotent,
  validateIdempotencyKey,
  type CommandResult,
} from '../idempotency';
import type { Clock, UnitOfWork } from '../ports';
import { toRequestView, type RequestView } from '../views';

export interface ChangeStatusCommand {
  requestId: string;
  newStatus: Status;
  idempotencyKey: string;
}

/**
 * Cas d'utilisation 5 : changer l'état d'une demande.
 * Ordre : charger → autoriser (rôle + ressource) → règle métier → sauvegarder,
 * le tout dans une seule transaction.
 */
export class ChangeStatus {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  async execute(actor: Actor, command: ChangeStatusCommand): Promise<CommandResult<RequestView>> {
    const key = validateIdempotencyKey(command.idempotencyKey);
    const print = fingerprint('change-status', actor.id, {
      requestId: command.requestId,
      newStatus: command.newStatus,
    });

    return this.uow.run((tx) =>
      runIdempotent(tx, this.clock, key, print, async () => {
        const request = await tx.requests.get(command.requestId);
        if (request === null) {
          throw new NotFoundError('Demande', command.requestId);
        }
        authorize(
          canChangeStatus(actor, request, command.newStatus),
          command.newStatus === 'CLOSED'
            ? 'Seul un superviseur peut fermer une demande.'
            : "Seuls le superviseur ou l'agent affecté peuvent changer l'état de cette demande.",
        );
        const updated = changeServiceRequestStatus(request, command.newStatus, this.clock.now());
        await tx.requests.save(updated);
        return toRequestView(updated, actor);
      }),
    );
  }
}
