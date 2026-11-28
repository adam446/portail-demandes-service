import { describe, expect, it } from 'vitest';
import {
  DATA_OWNER,
  addInternalNote,
  assignServiceRequest,
  changeServiceRequestStatus,
  createServiceRequest,
  type ServiceRequest,
  type Status,
} from '../../src/domain/service-request';
import {
  InvalidTransitionError,
  RequestClosedError,
  ValidationError,
} from '../../src/domain/errors';

const now = new Date('2026-11-28T10:00:00Z');

function newRequest(overrides: Partial<Parameters<typeof createServiceRequest>[0]> = {}) {
  return createServiceRequest({
    id: 'REQ-1',
    title: 'Écran noir',
    description: "Mon écran ne s'allume plus.",
    category: 'HARDWARE',
    requesterId: 'employee-1',
    now,
    ...overrides,
  });
}

/** Amène une demande à l'état voulu en passant par les transitions légales. */
function requestIn(status: Status): ServiceRequest {
  let request = newRequest();
  if (status === 'NEW') return request;
  request = assignServiceRequest(request, 'agent-17', now);
  if (status === 'ASSIGNED') return request;
  request = changeServiceRequestStatus(request, 'IN_PROGRESS', now);
  if (status === 'IN_PROGRESS') return request;
  request = changeServiceRequestStatus(request, 'RESOLVED', now);
  if (status === 'RESOLVED') return request;
  return changeServiceRequestStatus(request, 'CLOSED', now);
}

describe('Création d’une demande', () => {
  it('crée une demande valide à l’état NEW, avec un propriétaire de données identifié', () => {
    const request = newRequest({ title: '  Écran noir  ' });

    expect(request.status).toBe('NEW');
    expect(request.title).toBe('Écran noir');
    expect(request.assigneeId).toBeNull();
    expect(request.requesterId).toBe('employee-1');
    expect(request.dataOwner).toBe(DATA_OWNER);
  });

  it.each([
    ['title', { title: '' }],
    ['title', { title: '    ' }],
    ['description', { description: '' }],
    ['description', { description: '\n\t' }],
  ])('refuse un champ %s vide', (field, overrides) => {
    expect(() => newRequest(overrides)).toThrow(ValidationError);
    try {
      newRequest(overrides);
    } catch (error) {
      expect((error as ValidationError).field).toBe(field);
    }
  });

  it('refuse un titre trop long', () => {
    expect(() => newRequest({ title: 'x'.repeat(201) })).toThrow(ValidationError);
  });
});

describe('Machine d’états', () => {
  it('suit le parcours complet NEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED', () => {
    expect(requestIn('CLOSED').status).toBe('CLOSED');
  });

  it('refuse IN_PROGRESS si la demande n’est pas affectée', () => {
    expect(() => changeServiceRequestStatus(newRequest(), 'IN_PROGRESS', now)).toThrow(
      /affectée avant de passer à IN_PROGRESS/,
    );
  });

  it.each<Status>(['NEW', 'ASSIGNED', 'IN_PROGRESS'])(
    'refuse de fermer une demande %s (doit être RESOLVED)',
    (status) => {
      expect(() => changeServiceRequestStatus(requestIn(status), 'CLOSED', now)).toThrow(
        InvalidTransitionError,
      );
    },
  );

  it('refuse de sauter une étape (ASSIGNED → RESOLVED)', () => {
    expect(() => changeServiceRequestStatus(requestIn('ASSIGNED'), 'RESOLVED', now)).toThrow(
      InvalidTransitionError,
    );
  });

  it('permet de rouvrir une demande résolue (RESOLVED → IN_PROGRESS)', () => {
    const reopened = changeServiceRequestStatus(requestIn('RESOLVED'), 'IN_PROGRESS', now);
    expect(reopened.status).toBe('IN_PROGRESS');
  });

  it('affecter une demande NEW la fait passer à ASSIGNED', () => {
    const assigned = assignServiceRequest(newRequest(), 'agent-17', now);
    expect(assigned.status).toBe('ASSIGNED');
    expect(assigned.assigneeId).toBe('agent-17');
  });

  it('réaffecter une demande en cours garde l’état IN_PROGRESS', () => {
    const reassigned = assignServiceRequest(requestIn('IN_PROGRESS'), 'agent-22', now);
    expect(reassigned.status).toBe('IN_PROGRESS');
    expect(reassigned.assigneeId).toBe('agent-22');
  });
});

describe('Demande fermée', () => {
  const closed = requestIn('CLOSED');

  it('ne peut plus changer d’état', () => {
    expect(() => changeServiceRequestStatus(closed, 'IN_PROGRESS', now)).toThrow(
      RequestClosedError,
    );
  });

  it('ne peut plus être réaffectée', () => {
    expect(() => assignServiceRequest(closed, 'agent-22', now)).toThrow(RequestClosedError);
  });

  it('ne peut plus recevoir de note', () => {
    expect(() =>
      addInternalNote(closed, { id: 'N-1', authorId: 'agent-17', body: 'x' }, now),
    ).toThrow(RequestClosedError);
  });
});

describe('Notes internes', () => {
  it('ajoute une note sans modifier la demande d’origine', () => {
    const original = requestIn('ASSIGNED');
    const updated = addInternalNote(
      original,
      { id: 'N-1', authorId: 'agent-17', body: 'Câble à vérifier' },
      now,
    );

    expect(updated.internalNotes).toHaveLength(1);
    expect(updated.internalNotes[0]?.body).toBe('Câble à vérifier');
    expect(original.internalNotes).toHaveLength(0);
  });

  it('refuse une note vide', () => {
    expect(() =>
      addInternalNote(requestIn('ASSIGNED'), { id: 'N-1', authorId: 'agent-17', body: ' ' }, now),
    ).toThrow(ValidationError);
  });
});
