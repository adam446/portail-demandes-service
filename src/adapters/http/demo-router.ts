/**
 * Routes de DÉMONSTRATION seulement (désactivées si DEMO=false).
 * Permettent de simuler une panne de la persistance pendant la présentation.
 */
import express from 'express';
import { z } from 'zod';
import type { FailureMode, InMemoryDatabase } from '../persistence/in-memory/in-memory-database';

const failureBody = z.object({
  mode: z.enum(['none', 'unavailable', 'idempotency-write']),
});

export function createDemoRouter(database: InMemoryDatabase) {
  const router = express.Router();

  router.get('/persistence', (_req, res) => {
    res.json({ mode: database.failureMode });
  });

  router.post('/persistence', (req, res) => {
    const { mode } = failureBody.parse(req.body);
    database.failureMode = mode satisfies FailureMode;
    res.json({ mode: database.failureMode });
  });

  return router;
}
