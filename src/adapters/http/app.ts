/**
 * Adaptateur HTTP : transforme une requête Web en appel de cas d'utilisation,
 * puis le résultat en réponse JSON. Aucune règle métier ici.
 */
import express, { type Request, type Response, type Router } from 'express';
import type { Actor } from '../../domain/actor';
import type { ActorDirectory } from '../../application/ports';
import type { CommandResult } from '../../application/idempotency';
import type { UseCases } from '../../composition';
import { MissingIdempotencyKeyError, errorHandler } from './error-mapping';
import { addNoteBody, assignBody, changeStatusBody, createRequestBody, listQuery } from './schemas';

export const ACTOR_HEADER = 'x-actor-id';
export const IDEMPOTENCY_HEADER = 'idempotency-key';
export const REPLAYED_HEADER = 'Idempotent-Replayed';

export interface HttpAppOptions {
  useCases: UseCases;
  directory: ActorDirectory;
  /** Routes supplémentaires (ex. démo), montées sous /api/_demo. */
  demoRouter?: Router;
  /** Dossier de l'interface compilée à servir (production). */
  staticDir?: string;
}

/**
 * Identité simulée : l'en-tête X-Actor-Id remplace ici un jeton d'authentification.
 * Le rôle est retrouvé côté serveur dans l'annuaire.
 */
async function currentActor(req: Request, useCases: UseCases): Promise<Actor> {
  return useCases.resolveActor.execute(req.header(ACTOR_HEADER));
}

function idempotencyKey(req: Request): string {
  const key = req.header(IDEMPOTENCY_HEADER);
  if (key === undefined || key.trim().length === 0) {
    throw new MissingIdempotencyKeyError(
      'En-tête Idempotency-Key obligatoire pour toute commande.',
    );
  }
  return key;
}

function sendCommandResult<T>(res: Response, result: CommandResult<T>, status: number): void {
  res.setHeader(REPLAYED_HEADER, String(result.replayed));
  res.status(status).json(result.value);
}

export function createHttpApp({ useCases, directory, demoRouter, staticDir }: HttpAppOptions) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  const api = express.Router();

  // Utilisateurs de démonstration (pour le sélecteur de l'interface).
  api.get('/actors', async (_req, res) => {
    res.json(await directory.list());
  });

  // 1. Créer une demande
  api.post('/requests', async (req, res) => {
    const actor = await currentActor(req, useCases);
    const body = createRequestBody.parse(req.body);
    const result = await useCases.createRequest.execute(actor, {
      ...body,
      idempotencyKey: idempotencyKey(req),
    });
    sendCommandResult(res, result, 201);
  });

  // 3. Lister selon un filtre
  api.get('/requests', async (req, res) => {
    const actor = await currentActor(req, useCases);
    const filter = listQuery.parse(req.query);
    res.json(await useCases.listRequests.execute(actor, filter));
  });

  // 2. Consulter par identifiant
  api.get('/requests/:id', async (req, res) => {
    const actor = await currentActor(req, useCases);
    res.json(await useCases.getRequest.execute(actor, req.params.id));
  });

  // 4. Affecter à un agent
  api.post('/requests/:id/assignment', async (req, res) => {
    const actor = await currentActor(req, useCases);
    const body = assignBody.parse(req.body);
    const result = await useCases.assignRequest.execute(actor, {
      requestId: req.params.id,
      agentId: body.agentId,
      idempotencyKey: idempotencyKey(req),
    });
    sendCommandResult(res, result, 200);
  });

  // 5. Changer l'état
  api.post('/requests/:id/status', async (req, res) => {
    const actor = await currentActor(req, useCases);
    const body = changeStatusBody.parse(req.body);
    const result = await useCases.changeStatus.execute(actor, {
      requestId: req.params.id,
      newStatus: body.newStatus,
      idempotencyKey: idempotencyKey(req),
    });
    sendCommandResult(res, result, 200);
  });

  // 6. Ajouter une note interne
  api.post('/requests/:id/notes', async (req, res) => {
    const actor = await currentActor(req, useCases);
    const body = addNoteBody.parse(req.body);
    const result = await useCases.addInternalNote.execute(actor, {
      requestId: req.params.id,
      body: body.body,
      idempotencyKey: idempotencyKey(req),
    });
    sendCommandResult(res, result, 201);
  });

  if (demoRouter !== undefined) {
    api.use('/_demo', demoRouter);
  }

  api.use((_req, res) => {
    res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: 'Route inconnue.' } });
  });

  app.use('/api', api);

  if (staticDir !== undefined) {
    app.use(express.static(staticDir));
  }

  app.use(errorHandler);
  return app;
}
