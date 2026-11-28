import type { Actor } from '../../domain/actor';
import { UnauthenticatedError } from '../errors';
import type { ActorDirectory } from '../ports';

/**
 * Établit l'identité de l'appelant à partir de son identifiant.
 * Le rôle vient de l'annuaire côté serveur, jamais de ce que le client prétend.
 */
export class ResolveActor {
  constructor(private readonly directory: ActorDirectory) {}

  async execute(actorId: string | undefined): Promise<Actor> {
    if (actorId === undefined || actorId.trim().length === 0) {
      throw new UnauthenticatedError('Utilisateur non identifié.');
    }
    const actor = await this.directory.findById(actorId);
    if (actor === null) {
      throw new UnauthenticatedError(`Utilisateur inconnu : ${actorId}.`);
    }
    return actor;
  }
}
