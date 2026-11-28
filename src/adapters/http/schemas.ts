/**
 * Validation d'INTERFACE : forme et types des données reçues par HTTP.
 * Elle ne remplace pas les règles métier (titre non vide, transitions…),
 * qui restent dans le domaine et s'appliquent quel que soit le transport.
 */
import { z } from 'zod';
import { CATEGORIES, STATUSES } from '../../domain/service-request';

export const createRequestBody = z.object({
  title: z.string(),
  description: z.string(),
  category: z.enum(CATEGORIES),
});

export const assignBody = z.object({
  agentId: z.string(),
});

export const changeStatusBody = z.object({
  newStatus: z.enum(STATUSES),
});

export const addNoteBody = z.object({
  body: z.string(),
});

export const listQuery = z.object({
  status: z.enum(STATUSES).optional(),
  category: z.enum(CATEGORIES).optional(),
  assigneeId: z.string().min(1).optional(),
});
