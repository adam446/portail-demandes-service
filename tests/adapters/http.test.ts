import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createHttpApp } from '../../src/adapters/http/app';
import { createDemoRouter } from '../../src/adapters/http/demo-router';
import { buildContainer, type Container } from '../../src/composition';

let container: Container;
let app: ReturnType<typeof createHttpApp>;
let n = 0;
const key = () => `http-key-${++n}`;

beforeEach(() => {
  container = buildContainer();
  app = createHttpApp({
    useCases: container.useCases,
    directory: container.directory,
    demoRouter: createDemoRouter(container.database),
  });
});

const validBody = { title: 'Souris', description: 'Ne clique plus.', category: 'HARDWARE' };

function create(actor = 'employee-1', body: object = validBody, idempotencyKey = key()) {
  return request(app)
    .post('/api/requests')
    .set('X-Actor-Id', actor)
    .set('Idempotency-Key', idempotencyKey)
    .send(body);
}

describe('Contrat HTTP — POST /api/requests', () => {
  it('201 et la demande créée', async () => {
    const res = await create();

    expect(res.status).toBe(201);
    expect(res.headers['idempotent-replayed']).toBe('false');
    expect(res.body).toMatchObject({ status: 'NEW', requesterId: 'employee-1', title: 'Souris' });
    expect(res.body.internalNotes).toBeNull();
  });

  it('400 VALIDATION_ERROR pour un titre vide (règle métier)', async () => {
    const res = await create('employee-1', { ...validBody, title: '' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', details: { field: 'title' } });
  });

  it('400 INVALID_INPUT pour une catégorie inconnue (validation d’interface)', async () => {
    const res = await create('employee-1', { ...validBody, category: 'PIZZA' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
  });

  it('400 sans clé d’idempotence', async () => {
    const res = await request(app)
      .post('/api/requests')
      .set('X-Actor-Id', 'employee-1')
      .send(validBody);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('401 pour un utilisateur inconnu', async () => {
    const res = await create('intrus');
    expect(res.status).toBe(401);
  });

  it('même commande reçue deux fois : même réponse, une seule demande', async () => {
    const first = await create('employee-1', validBody, 'double-01');
    const second = await create('employee-1', validBody, 'double-01');

    expect(second.status).toBe(201);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.body.id).toBe(first.body.id);
    const list = await request(app).get('/api/requests').set('X-Actor-Id', 'supervisor-1');
    expect(list.body).toHaveLength(1);
  });

  it('409 si la clé est réutilisée pour une autre commande', async () => {
    await create('employee-1', validBody, 'reuse-01');
    const res = await create('employee-1', { ...validBody, title: 'Autre' }, 'reuse-01');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });
});

describe('Contrat HTTP — GET /api/requests/:id', () => {
  it('404 pour une demande inexistante', async () => {
    const res = await request(app).get('/api/requests/REQ-9999').set('X-Actor-Id', 'agent-17');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('403 si un employé consulte la demande d’un autre', async () => {
    const created = await create('employee-1');
    const res = await request(app)
      .get(`/api/requests/${created.body.id}`)
      .set('X-Actor-Id', 'employee-2');

    expect(res.status).toBe(403);
  });
});

describe('Contrat HTTP — POST /api/requests/:id/status', () => {
  async function resolvedRequest(): Promise<string> {
    const { body } = await create();
    await request(app)
      .post(`/api/requests/${body.id}/assignment`)
      .set('X-Actor-Id', 'supervisor-1')
      .set('Idempotency-Key', key())
      .send({ agentId: 'agent-17' })
      .expect(200);
    for (const newStatus of ['IN_PROGRESS', 'RESOLVED']) {
      await request(app)
        .post(`/api/requests/${body.id}/status`)
        .set('X-Actor-Id', 'agent-17')
        .set('Idempotency-Key', key())
        .send({ newStatus })
        .expect(200);
    }
    return body.id;
  }

  function changeStatus(id: string, actor: string, newStatus: string) {
    return request(app)
      .post(`/api/requests/${id}/status`)
      .set('X-Actor-Id', actor)
      .set('Idempotency-Key', key())
      .send({ newStatus });
  }

  it('403 si un agent tente de fermer, même en contournant l’interface', async () => {
    const id = await resolvedRequest();
    const res = await changeStatus(id, 'agent-17', 'CLOSED');

    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/superviseur/);
  });

  it('200 quand le superviseur ferme une demande résolue', async () => {
    const id = await resolvedRequest();
    const res = await changeStatus(id, 'supervisor-1', 'CLOSED');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CLOSED');
  });

  it('409 INVALID_TRANSITION pour une transition interdite', async () => {
    const { body } = await create();
    const res = await changeStatus(body.id, 'supervisor-1', 'IN_PROGRESS');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
  });
});

describe('Dépendance indisponible', () => {
  it('503 + Retry-After quand la persistance ne répond pas, puis reprise normale', async () => {
    await request(app).post('/api/_demo/persistence').send({ mode: 'unavailable' }).expect(200);

    const failed = await create('employee-1', validBody, 'outage-01');
    expect(failed.status).toBe(503);
    expect(failed.headers['retry-after']).toBe('5');
    expect(failed.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');

    await request(app).post('/api/_demo/persistence').send({ mode: 'none' }).expect(200);

    const retried = await create('employee-1', validBody, 'outage-01');
    expect(retried.status).toBe(201);
    expect(retried.headers['idempotent-replayed']).toBe('false');
  });
});
