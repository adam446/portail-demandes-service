import type { Actor } from '../../domain/actor';
import { addInternalNote } from '../../domain/service-request';
import { authorize, canAddInternalNote } from '../authorization';
import { NotFoundError } from '../errors';
import {
  fingerprint,
  runIdempotent,
  validateIdempotencyKey,
  type CommandResult,
} from '../idempotency';
import type { Clock, IdGenerator, UnitOfWork } from '../ports';
import { toRequestView, type RequestView } from '../views';

export interface AddInternalNoteCommand {
  requestId: string;
  body: string;
  idempotencyKey: string;
}

/** Cas d'utilisation 6 : ajouter une note interne. */
export class AddInternalNote {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(
    actor: Actor,
    command: AddInternalNoteCommand,
  ): Promise<CommandResult<RequestView>> {
    authorize(
      canAddInternalNote(actor),
      'Seuls les agents et superviseurs ajoutent des notes internes.',
    );
    const key = validateIdempotencyKey(command.idempotencyKey);
    const print = fingerprint('add-internal-note', actor.id, {
      requestId: command.requestId,
      body: command.body,
    });

    return this.uow.run((tx) =>
      runIdempotent(tx, this.clock, key, print, async () => {
        const request = await tx.requests.get(command.requestId);
        if (request === null) {
          throw new NotFoundError('Demande', command.requestId);
        }
        const updated = addInternalNote(
          request,
          { id: this.ids.next('NOTE'), authorId: actor.id, body: command.body },
          this.clock.now(),
        );
        await tx.requests.save(updated);
        return toRequestView(updated, actor);
      }),
    );
  }
}
