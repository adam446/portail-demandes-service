/**
 * Modèle de lecture exposé par le contrat public.
 * Les notes internes sont retirées ici, côté serveur, selon le rôle :
 * un employé ne les reçoit jamais, même en appelant l'API directement.
 */
import type { Actor } from '../domain/actor';
import type { Category, ServiceRequest, Status } from '../domain/service-request';
import { canViewInternalNotes } from './authorization';

export interface InternalNoteView {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface RequestView {
  id: string;
  dataOwner: string;
  title: string;
  description: string;
  category: Category;
  status: Status;
  requesterId: string;
  assigneeId: string | null;
  /** null = l'appelant n'a pas le droit de voir les notes internes. */
  internalNotes: InternalNoteView[] | null;
  createdAt: string;
  updatedAt: string;
}

export function toRequestView(request: ServiceRequest, actor: Actor): RequestView {
  return {
    id: request.id,
    dataOwner: request.dataOwner,
    title: request.title,
    description: request.description,
    category: request.category,
    status: request.status,
    requesterId: request.requesterId,
    assigneeId: request.assigneeId,
    internalNotes: canViewInternalNotes(actor)
      ? request.internalNotes.map((note) => ({
          id: note.id,
          authorId: note.authorId,
          body: note.body,
          createdAt: note.createdAt.toISOString(),
        }))
      : null,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}
