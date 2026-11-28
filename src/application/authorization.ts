/**
 * Politique d'autorisation : UN seul endroit où sont décidés les droits.
 * Appelée par les cas d'utilisation, côté serveur, avant toute modification.
 * L'interface peut cacher des boutons, mais ce n'est jamais une protection.
 */
import type { Actor } from '../domain/actor';
import type { ServiceRequest, Status } from '../domain/service-request';
import { ForbiddenError } from './errors';

export function canCreateRequest(actor: Actor): boolean {
  return actor.role === 'EMPLOYEE' || actor.role === 'AGENT' || actor.role === 'SUPERVISOR';
}

/** Un employé ne voit que ses propres demandes ; agents et superviseurs voient tout. */
export function canViewRequest(actor: Actor, request: ServiceRequest): boolean {
  if (actor.role === 'EMPLOYEE') {
    return request.requesterId === actor.id;
  }
  return true;
}

/** Seuls les superviseurs affectent les demandes. */
export function canAssign(actor: Actor): boolean {
  return actor.role === 'SUPERVISOR';
}

/**
 * - Fermer (CLOSED) : superviseur seulement.
 * - Autres changements : le superviseur, ou l'agent affecté à la demande.
 * - Un employé ne change jamais l'état.
 */
export function canChangeStatus(actor: Actor, request: ServiceRequest, newStatus: Status): boolean {
  if (actor.role === 'SUPERVISOR') return true;
  if (newStatus === 'CLOSED') return false;
  return actor.role === 'AGENT' && request.assigneeId === actor.id;
}

/** Notes internes : réservées aux agents et superviseurs. */
export function canAddInternalNote(actor: Actor): boolean {
  return actor.role === 'AGENT' || actor.role === 'SUPERVISOR';
}

export function canViewInternalNotes(actor: Actor): boolean {
  return actor.role === 'AGENT' || actor.role === 'SUPERVISOR';
}

/** Lève ForbiddenError si `allowed` est faux. */
export function authorize(allowed: boolean, message: string): void {
  if (!allowed) {
    throw new ForbiddenError(message);
  }
}
