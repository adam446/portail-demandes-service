import { InvalidTransitionError, RequestClosedError, ValidationError } from './errors';

/**
 * Module propriétaire des données « demande de service ».
 * Lui seul définit, modifie et protège ces données ; les autres modules passent
 * par son contrat public (cas d'utilisation / API HTTP), jamais par son stockage.
 */
export const DATA_OWNER = 'service-requests' as const;

export const STATUSES = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;
export type Status = (typeof STATUSES)[number];

export const CATEGORIES = ['IT_PROBLEM', 'ACCESS', 'HARDWARE', 'INCIDENT', 'QUESTION'] as const;
export type Category = (typeof CATEGORIES)[number];

export const TITLE_MAX_LENGTH = 200;
export const DESCRIPTION_MAX_LENGTH = 5000;
export const NOTE_MAX_LENGTH = 2000;

export interface InternalNote {
  readonly id: string;
  readonly authorId: string;
  readonly body: string;
  readonly createdAt: Date;
}

/**
 * Une demande de service. Valeur immuable : chaque opération retourne une
 * nouvelle demande, ce qui rend les règles faciles à tester et évite qu'un
 * échec à mi-chemin laisse un objet à moitié modifié.
 */
export interface ServiceRequest {
  readonly id: string;
  readonly dataOwner: typeof DATA_OWNER;
  readonly title: string;
  readonly description: string;
  readonly category: Category;
  readonly status: Status;
  readonly requesterId: string;
  readonly assigneeId: string | null;
  readonly internalNotes: readonly InternalNote[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface NewServiceRequest {
  id: string;
  title: string;
  description: string;
  category: Category;
  requesterId: string;
  now: Date;
}

/**
 * Transitions permises par changeStatus.
 * NEW → ASSIGNED passe uniquement par assign() (il faut un agent).
 * RESOLVED → IN_PROGRESS permet de rouvrir une demande dont la solution ne fonctionne pas.
 * CLOSED est un état final.
 */
const ALLOWED_TRANSITIONS: Readonly<Record<Status, readonly Status[]>> = {
  NEW: [],
  ASSIGNED: ['IN_PROGRESS'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  CLOSED: [],
};

function requireText(value: string, field: string, label: string, maxLength: number): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(`${label} ne peut pas être vide.`, field);
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${label} dépasse ${maxLength} caractères.`, field);
  }
  return trimmed;
}

function ensureNotClosed(request: ServiceRequest): void {
  if (request.status === 'CLOSED') {
    throw new RequestClosedError(request.id);
  }
}

/** Crée une demande valide à l'état NEW. */
export function createServiceRequest(input: NewServiceRequest): ServiceRequest {
  if (input.requesterId.trim().length === 0) {
    throw new ValidationError('Le demandeur doit être identifié.', 'requesterId');
  }
  if (!CATEGORIES.includes(input.category)) {
    throw new ValidationError(`Catégorie inconnue : ${String(input.category)}.`, 'category');
  }
  return {
    id: input.id,
    dataOwner: DATA_OWNER,
    title: requireText(input.title, 'title', 'Le titre', TITLE_MAX_LENGTH),
    description: requireText(
      input.description,
      'description',
      'La description',
      DESCRIPTION_MAX_LENGTH,
    ),
    category: input.category,
    status: 'NEW',
    requesterId: input.requesterId,
    assigneeId: null,
    internalNotes: [],
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/**
 * Affecte (ou réaffecte) la demande à un agent.
 * NEW passe à ASSIGNED ; une demande déjà en traitement garde son état.
 */
export function assignServiceRequest(
  request: ServiceRequest,
  agentId: string,
  now: Date,
): ServiceRequest {
  ensureNotClosed(request);
  if (agentId.trim().length === 0) {
    throw new ValidationError("L'agent doit être identifié.", 'agentId');
  }
  if (request.status === 'RESOLVED') {
    throw new InvalidTransitionError(
      request.status,
      'ASSIGNED',
      'une demande résolue doit être rouverte avant d’être réaffectée',
    );
  }
  return {
    ...request,
    assigneeId: agentId,
    status: request.status === 'NEW' ? 'ASSIGNED' : request.status,
    updatedAt: now,
  };
}

/** Indique si la machine d'états permet from → to (sans considérer les rôles). */
export function canTransition(from: Status, to: Status): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** Change l'état en respectant la machine d'états et les invariants. */
export function changeServiceRequestStatus(
  request: ServiceRequest,
  newStatus: Status,
  now: Date,
): ServiceRequest {
  ensureNotClosed(request);
  if (newStatus === 'IN_PROGRESS' && request.assigneeId === null) {
    throw new InvalidTransitionError(
      request.status,
      newStatus,
      'la demande doit être affectée avant de passer à IN_PROGRESS',
    );
  }
  if (newStatus === 'CLOSED' && request.status !== 'RESOLVED') {
    throw new InvalidTransitionError(
      request.status,
      newStatus,
      'la demande doit être RESOLVED avant de passer à CLOSED',
    );
  }
  if (!canTransition(request.status, newStatus)) {
    throw new InvalidTransitionError(request.status, newStatus, 'transition non prévue');
  }
  return { ...request, status: newStatus, updatedAt: now };
}

/** Ajoute une note interne (visible seulement par les rôles autorisés). */
export function addInternalNote(
  request: ServiceRequest,
  note: { id: string; authorId: string; body: string },
  now: Date,
): ServiceRequest {
  ensureNotClosed(request);
  const body = requireText(note.body, 'body', 'La note', NOTE_MAX_LENGTH);
  return {
    ...request,
    internalNotes: [
      ...request.internalNotes,
      { id: note.id, authorId: note.authorId, body, createdAt: now },
    ],
    updatedAt: now,
  };
}
