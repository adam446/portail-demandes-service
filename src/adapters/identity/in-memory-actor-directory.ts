import type { ActorDirectory } from '../../application/ports';
import type { Actor } from '../../domain/actor';

/**
 * Annuaire simulé (voir fiche de conception, « risques à faire approuver »).
 * En production, il serait remplacé par un adaptateur vers le fournisseur
 * d'identité de l'organisation, sans toucher au coeur.
 */
export class InMemoryActorDirectory implements ActorDirectory {
  private readonly actors: Map<string, Actor>;

  constructor(actors: Actor[]) {
    this.actors = new Map(actors.map((actor) => [actor.id, actor]));
  }

  async findById(id: string): Promise<Actor | null> {
    return this.actors.get(id) ?? null;
  }

  async list(): Promise<Actor[]> {
    return [...this.actors.values()];
  }
}

export const DEMO_ACTORS: Actor[] = [
  { id: 'employee-1', role: 'EMPLOYEE', displayName: 'Employé 1' },
  { id: 'employee-2', role: 'EMPLOYEE', displayName: 'Employé 2' },
  { id: 'agent-17', role: 'AGENT', displayName: 'Agent 17' },
  { id: 'agent-22', role: 'AGENT', displayName: 'Agent 22' },
  { id: 'supervisor-1', role: 'SUPERVISOR', displayName: 'Superviseur 1' },
];
