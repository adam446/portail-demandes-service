/**
 * Composition explicite des dépendances (« composition root »).
 * C'est le SEUL endroit qui connaît à la fois le coeur et les adaptateurs concrets.
 * Pour passer à PostgreSQL, on remplacerait ici les adaptateurs en mémoire par
 * des adaptateurs SQL ; le domaine et les cas d'utilisation ne changeraient pas.
 */
import type { ActorDirectory, Clock, IdGenerator } from './application/ports';
import { AddInternalNote } from './application/use-cases/add-internal-note';
import { AssignRequest } from './application/use-cases/assign-request';
import { ChangeStatus } from './application/use-cases/change-status';
import { CreateRequest } from './application/use-cases/create-request';
import { GetRequest } from './application/use-cases/get-request';
import { ListRequests } from './application/use-cases/list-requests';
import { ResolveActor } from './application/use-cases/resolve-actor';
import { DEMO_ACTORS, InMemoryActorDirectory } from './adapters/identity/in-memory-actor-directory';
import { InMemoryDatabase } from './adapters/persistence/in-memory/in-memory-database';
import { InMemoryRequestRepository } from './adapters/persistence/in-memory/in-memory-request-repository';
import { InMemoryUnitOfWork } from './adapters/persistence/in-memory/in-memory-unit-of-work';
import { SequentialIdGenerator, SystemClock } from './adapters/system';

export interface UseCases {
  resolveActor: ResolveActor;
  createRequest: CreateRequest;
  getRequest: GetRequest;
  listRequests: ListRequests;
  assignRequest: AssignRequest;
  changeStatus: ChangeStatus;
  addInternalNote: AddInternalNote;
}

export interface Container {
  useCases: UseCases;
  directory: ActorDirectory;
  /** Exposé pour les tests et le mode démo (simulation de panne). */
  database: InMemoryDatabase;
}

export interface ContainerOptions {
  latencyMs?: number;
  clock?: Clock;
  ids?: IdGenerator;
}

export function buildContainer(options: ContainerOptions = {}): Container {
  // Adaptateurs concrets
  const database = new InMemoryDatabase({ latencyMs: options.latencyMs });
  const requests = new InMemoryRequestRepository(database);
  const uow = new InMemoryUnitOfWork(database);
  const directory = new InMemoryActorDirectory(DEMO_ACTORS);
  const clock = options.clock ?? new SystemClock();
  const ids = options.ids ?? new SequentialIdGenerator();

  // Cas d'utilisation, reliés aux ports
  const useCases: UseCases = {
    resolveActor: new ResolveActor(directory),
    createRequest: new CreateRequest(uow, clock, ids),
    getRequest: new GetRequest(requests),
    listRequests: new ListRequests(requests),
    assignRequest: new AssignRequest(uow, directory, clock),
    changeStatus: new ChangeStatus(uow, clock),
    addInternalNote: new AddInternalNote(uow, clock, ids),
  };

  return { useCases, directory, database };
}
