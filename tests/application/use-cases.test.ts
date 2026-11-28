import { beforeEach, describe, expect, it } from 'vitest';
import { buildContainer, type Container } from '../../src/composition';
import type { Actor } from '../../src/domain/actor';
import {
  InvalidTransitionError,
  RequestClosedError,
  ValidationError,
} from '../../src/domain/errors';
import {
  DependencyUnavailableError,
  ForbiddenError,
  IdempotencyConflictError,
  NotFoundError,
  UnauthenticatedError,
} from '../../src/application/errors';
import type { Status } from '../../src/domain/service-request';

const employee: Actor = { id: 'employee-1', role: 'EMPLOYEE', displayName: 'Employé 1' };
const otherEmployee: Actor = { id: 'employee-2', role: 'EMPLOYEE', displayName: 'Employé 2' };
const agent: Actor = { id: 'agent-17', role: 'AGENT', displayName: 'Agent 17' };
const otherAgent: Actor = { id: 'agent-22', role: 'AGENT', displayName: 'Agent 22' };
const supervisor: Actor = { id: 'supervisor-1', role: 'SUPERVISOR', displayName: 'Superviseur 1' };

let container: Container;
let keyCounter = 0;
const key = () => `key-${++keyCounter}`;

beforeEach(() => {
  container = buildContainer({ clock: { now: () => new Date('2026-11-28T10:00:00Z') } });
});

async function createRequest(actor: Actor = employee) {
  const result = await container.useCases.createRequest.execute(actor, {
    title: 'Accès au dossier partagé',
    description: 'Je n’ai pas accès au dossier Finances.',
    category: 'ACCESS',
    idempotencyKey: key(),
  });
  return result.value;
}

/** Amène une demande à l'état voulu, affectée à agent-17. */
async function requestIn(status: Status) {
  const { useCases } = container;
  const request = await createRequest();
  if (status === 'NEW') return request;
  await useCases.assignRequest.execute(supervisor, {
    requestId: request.id,
    agentId: agent.id,
    idempotencyKey: key(),
  });
  const path: Status[] = ['IN_PROGRESS', 'RESOLVED', 'CLOSED'];
  for (const next of path.slice(0, path.indexOf(status) + 1)) {
    await useCases.changeStatus.execute(supervisor, {
      requestId: request.id,
      newStatus: next,
      idempotencyKey: key(),
    });
  }
  return request;
}

describe('Créer une demande', () => {
  it('création valide : la demande est NEW et appartient à son demandeur', async () => {
    const request = await createRequest();

    expect(request.status).toBe('NEW');
    expect(request.requesterId).toBe(employee.id);
    expect(request.dataOwner).toBe('service-requests');
    const stored = await container.useCases.getRequest.execute(employee, request.id);
    expect(stored.title).toBe('Accès au dossier partagé');
  });

  it('création invalide : un titre vide est refusé et rien n’est enregistré', async () => {
    await expect(
      container.useCases.createRequest.execute(employee, {
        title: '   ',
        description: 'Description',
        category: 'QUESTION',
        idempotencyKey: key(),
      }),
    ).rejects.toThrow(ValidationError);

    expect(await container.useCases.listRequests.execute(supervisor, {})).toHaveLength(0);
  });
});

describe('Répétition de la même commande (idempotence)', () => {
  it('la même création reçue deux fois ne crée qu’une demande et rejoue la réponse', async () => {
    const command = {
      title: 'Clavier brisé',
      description: 'Touche Entrée coincée.',
      category: 'HARDWARE' as const,
      idempotencyKey: 'create-clavier-01',
    };

    const first = await container.useCases.createRequest.execute(employee, command);
    const second = await container.useCases.createRequest.execute(employee, command);

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.value).toEqual(first.value);
    expect(await container.useCases.listRequests.execute(supervisor, {})).toHaveLength(1);
  });

  it('deux envois simultanés de la même commande ne créent qu’un changement', async () => {
    const command = {
      title: 'Imprimante',
      description: 'Bourrage papier.',
      category: 'HARDWARE' as const,
      idempotencyKey: 'create-imprimante-01',
    };

    const results = await Promise.all([
      container.useCases.createRequest.execute(employee, command),
      container.useCases.createRequest.execute(employee, command),
    ]);

    expect(results.filter((r) => r.replayed)).toHaveLength(1);
    expect(await container.useCases.listRequests.execute(supervisor, {})).toHaveLength(1);
  });

  it('un changement d’état répété est appliqué une seule fois', async () => {
    const request = await requestIn('ASSIGNED');
    const command = {
      requestId: request.id,
      newStatus: 'IN_PROGRESS' as const,
      idempotencyKey: 'change-REQ-03',
    };

    await container.useCases.changeStatus.execute(agent, command);
    const repeated = await container.useCases.changeStatus.execute(agent, command);

    // Sans idempotence, la 2e réception serait une transition IN_PROGRESS → IN_PROGRESS interdite.
    expect(repeated.replayed).toBe(true);
    expect(repeated.value.status).toBe('IN_PROGRESS');
  });

  it('la même clé réutilisée pour une autre commande est refusée', async () => {
    const base = { description: 'd', category: 'QUESTION' as const, idempotencyKey: 'reused' };
    await container.useCases.createRequest.execute(employee, { ...base, title: 'Premier' });

    await expect(
      container.useCases.createRequest.execute(employee, { ...base, title: 'Deuxième' }),
    ).rejects.toThrow(IdempotencyConflictError);
  });

  it('une commande refusée n’est pas mémorisée : on peut la corriger avec la même clé', async () => {
    const command = { description: 'd', category: 'QUESTION' as const, idempotencyKey: 'retry' };
    await expect(
      container.useCases.createRequest.execute(employee, { ...command, title: '' }),
    ).rejects.toThrow(ValidationError);

    const result = await container.useCases.createRequest.execute(employee, {
      ...command,
      title: 'Corrigé',
    });
    expect(result.replayed).toBe(false);
  });
});

describe('Consulter une demande', () => {
  it('lecture d’une demande inexistante : NotFoundError', async () => {
    await expect(container.useCases.getRequest.execute(supervisor, 'REQ-9999')).rejects.toThrow(
      NotFoundError,
    );
  });

  it('un employé ne peut pas consulter la demande d’un autre employé', async () => {
    const request = await createRequest(employee);
    await expect(container.useCases.getRequest.execute(otherEmployee, request.id)).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('un employé ne voit que ses propres demandes dans la liste', async () => {
    await createRequest(employee);
    await createRequest(otherEmployee);

    const list = await container.useCases.listRequests.execute(employee, {});
    expect(list.map((r) => r.requesterId)).toEqual([employee.id]);
  });

  it('filtre la liste par état', async () => {
    await requestIn('NEW');
    await requestIn('ASSIGNED');

    const list = await container.useCases.listRequests.execute(supervisor, { status: 'ASSIGNED' });
    expect(list).toHaveLength(1);
    expect(list[0]?.status).toBe('ASSIGNED');
  });
});

describe('Autorisation côté serveur', () => {
  it('fermeture par un utilisateur non autorisé : un agent ne peut pas fermer', async () => {
    const request = await requestIn('RESOLVED');

    await expect(
      container.useCases.changeStatus.execute(agent, {
        requestId: request.id,
        newStatus: 'CLOSED',
        idempotencyKey: key(),
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('un superviseur peut fermer une demande résolue', async () => {
    const request = await requestIn('RESOLVED');
    const result = await container.useCases.changeStatus.execute(supervisor, {
      requestId: request.id,
      newStatus: 'CLOSED',
      idempotencyKey: key(),
    });
    expect(result.value.status).toBe('CLOSED');
  });

  it('un agent non affecté ne peut pas changer l’état', async () => {
    const request = await requestIn('ASSIGNED');
    await expect(
      container.useCases.changeStatus.execute(otherAgent, {
        requestId: request.id,
        newStatus: 'IN_PROGRESS',
        idempotencyKey: key(),
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('un employé ne peut pas affecter une demande', async () => {
    const request = await createRequest();
    await expect(
      container.useCases.assignRequest.execute(employee, {
        requestId: request.id,
        agentId: agent.id,
        idempotencyKey: key(),
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('on ne peut affecter qu’à un agent connu', async () => {
    const request = await createRequest();
    await expect(
      container.useCases.assignRequest.execute(supervisor, {
        requestId: request.id,
        agentId: employee.id,
        idempotencyKey: key(),
      }),
    ).rejects.toThrow(ValidationError);
  });

  it('un employé ne peut pas ajouter de note interne', async () => {
    const request = await createRequest();
    await expect(
      container.useCases.addInternalNote.execute(employee, {
        requestId: request.id,
        body: 'Note',
        idempotencyKey: key(),
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('les notes internes sont retirées de la réponse pour un employé', async () => {
    const request = await requestIn('ASSIGNED');
    await container.useCases.addInternalNote.execute(agent, {
      requestId: request.id,
      body: 'Vérifier les droits AD',
      idempotencyKey: key(),
    });

    const asEmployee = await container.useCases.getRequest.execute(employee, request.id);
    const asAgent = await container.useCases.getRequest.execute(agent, request.id);

    expect(asEmployee.internalNotes).toBeNull();
    expect(asAgent.internalNotes?.map((n) => n.body)).toEqual(['Vérifier les droits AD']);
  });

  it('un utilisateur inconnu n’est pas authentifié', async () => {
    await expect(container.useCases.resolveActor.execute('intrus')).rejects.toThrow(
      UnauthenticatedError,
    );
  });
});

describe('Transitions interdites', () => {
  it('même un superviseur ne peut pas fermer une demande IN_PROGRESS', async () => {
    const request = await requestIn('IN_PROGRESS');
    await expect(
      container.useCases.changeStatus.execute(supervisor, {
        requestId: request.id,
        newStatus: 'CLOSED',
        idempotencyKey: key(),
      }),
    ).rejects.toThrow(InvalidTransitionError);
  });

  it('une demande fermée ne peut plus être modifiée par un agent', async () => {
    const request = await requestIn('CLOSED');
    await expect(
      container.useCases.addInternalNote.execute(agent, {
        requestId: request.id,
        body: 'Encore une note',
        idempotencyKey: key(),
      }),
    ).rejects.toThrow(RequestClosedError);
  });
});

describe('Échec de l’adaptateur de persistance', () => {
  it('stockage indisponible : DependencyUnavailableError et aucune donnée créée', async () => {
    container.database.failureMode = 'unavailable';

    await expect(createRequest()).rejects.toThrow(DependencyUnavailableError);
    await expect(container.useCases.listRequests.execute(supervisor, {})).rejects.toThrow(
      DependencyUnavailableError,
    );

    container.database.failureMode = 'none';
    expect(await container.useCases.listRequests.execute(supervisor, {})).toHaveLength(0);
  });

  it('échec à mi-chemin : la transaction annule la demande déjà écrite', async () => {
    container.database.failureMode = 'idempotency-write';

    await expect(
      container.useCases.createRequest.execute(employee, {
        title: 'Titre',
        description: 'Description',
        category: 'INCIDENT',
        idempotencyKey: 'partial-01',
      }),
    ).rejects.toThrow(DependencyUnavailableError);

    container.database.failureMode = 'none';
    expect(await container.useCases.listRequests.execute(supervisor, {})).toHaveLength(0);

    // La reprise avec la même clé fonctionne et ne crée qu'une demande.
    await container.useCases.createRequest.execute(employee, {
      title: 'Titre',
      description: 'Description',
      category: 'INCIDENT',
      idempotencyKey: 'partial-01',
    });
    expect(await container.useCases.listRequests.execute(supervisor, {})).toHaveLength(1);
  });
});
