import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, type Actor, type ApiClient, type RequestView, type Status } from '../api';
import {
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
  initials,
  timeAgo,
} from '../labels';
import { useCommand } from '../use-command';
import { ErrorMessage } from './ErrorMessage';

interface Props {
  api: ApiClient;
  actor: Actor;
  /** Tous les utilisateurs connus (pour afficher les noms et choisir un agent). */
  actors: Actor[];
  requestId: string;
  /** Mode test : affiche aussi les actions que le rôle n'est pas censé faire. */
  showAllActions: boolean;
  onChanged: () => void;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; request: RequestView };

/**
 * Ce que l'interface PROPOSE selon le rôle. Simple confort d'utilisation :
 * le serveur revérifie tout (voir src/application/authorization.ts).
 */
function suggestedTransitions(request: RequestView, actor: Actor): Status[] {
  const next: Partial<Record<Status, Status[]>> = {
    ASSIGNED: ['IN_PROGRESS'],
    IN_PROGRESS: ['RESOLVED'],
    RESOLVED: ['IN_PROGRESS', 'CLOSED'],
  };
  const candidates = next[request.status] ?? [];
  if (actor.role === 'SUPERVISOR') return candidates;
  if (actor.role === 'AGENT' && request.assigneeId === actor.id) {
    return candidates.filter((s) => s !== 'CLOSED');
  }
  return [];
}

const ALL_STATUSES: Status[] = ['IN_PROGRESS', 'RESOLVED', 'CLOSED'];

/** Parcours de la demande dans la machine d'états. */
function StatusStepper({ status }: { status: Status }) {
  const current = STATUS_ORDER.indexOf(status);
  return (
    <ol className="stepper" aria-label="Parcours de la demande">
      {STATUS_ORDER.map((step, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'todo';
        return (
          <li
            key={step}
            className={`step step-${state}`}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className="step-dot" aria-hidden="true">
              {state === 'done' ? '✓' : index + 1}
            </span>
            <span className="step-label">{STATUS_LABELS[step]}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function RequestDetail({ api, actor, actors, requestId, showAllActions, onChanged }: Props) {
  const agents = actors.filter((a) => a.role === 'AGENT');
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [agentId, setAgentId] = useState(agents[0]?.id ?? '');
  const [note, setNote] = useState('');

  const nameOf = (id: string | null) =>
    id === null ? null : (actors.find((a) => a.id === id)?.displayName ?? id);

  const fetchRequest = useCallback(async () => {
    setLoad({ status: 'loading' });
    try {
      setLoad({ status: 'ready', request: await api.getRequest(actor.id, requestId) });
    } catch (error) {
      setLoad({
        status: 'error',
        error: error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', 'Erreur inattendue.'),
      });
    }
  }, [api, actor.id, requestId]);

  useEffect(() => {
    void fetchRequest();
  }, [fetchRequest]);

  const command = useCommand<RequestView>((request) => {
    setLoad({ status: 'ready', request });
    setNote('');
    onChanged();
  });

  if (load.status === 'loading') {
    return (
      <section className="card" aria-busy="true">
        <div className="skeleton skeleton-title" />
        <div className="skeleton" />
        <div className="skeleton skeleton-short" />
        <p className="sr-only">Chargement de la demande…</p>
      </section>
    );
  }
  if (load.status === 'error') {
    return (
      <section className="card">
        <ErrorMessage error={load.error} onRetry={fetchRequest} />
      </section>
    );
  }

  const { request } = load;
  const pending = command.state.status === 'pending';
  const transitions = showAllActions ? ALL_STATUSES : suggestedTransitions(request, actor);
  const canAssign = showAllActions || (actor.role === 'SUPERVISOR' && request.status !== 'CLOSED');
  const canNote = showAllActions || (actor.role !== 'EMPLOYEE' && request.status !== 'CLOSED');
  const hasActions = transitions.length > 0 || canAssign;

  function addNote(event: FormEvent) {
    event.preventDefault();
    void command.run((key) => api.addNote(actor.id, key, request.id, note));
  }

  return (
    <section className="card detail" aria-label={`Demande ${request.id}`}>
      <div className="detail-head">
        <span className="category-icon" aria-hidden="true">
          {CATEGORY_ICONS[request.category]}
        </span>
        <div>
          <p className="eyebrow">
            {request.id} · {CATEGORY_LABELS[request.category]}
          </p>
          <h2>{request.title}</h2>
        </div>
        <span className={`badge badge-${request.status}`}>{STATUS_LABELS[request.status]}</span>
      </div>

      <StatusStepper status={request.status} />

      <p className="description">{request.description}</p>

      <dl className="meta">
        <div>
          <dt>Demandeur</dt>
          <dd>{nameOf(request.requesterId)}</dd>
        </div>
        <div>
          <dt>Agent</dt>
          <dd>{nameOf(request.assigneeId) ?? <span className="muted">Non affectée</span>}</dd>
        </div>
        <div>
          <dt>Mise à jour</dt>
          <dd>{timeAgo(request.updatedAt)}</dd>
        </div>
        <div>
          <dt>Propriétaire des données</dt>
          <dd>
            <code>{request.dataOwner}</code>
          </dd>
        </div>
      </dl>

      {hasActions && (
        <div className="action-panel">
          {transitions.length > 0 && (
            <div className="action-row">
              <span className="action-label">Changer l’état</span>
              <div className="btn-group">
                {transitions.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`btn ${status === 'CLOSED' ? 'btn-dark' : 'btn-secondary'}`}
                    disabled={pending}
                    onClick={() =>
                      void command.run((key) => api.changeStatus(actor.id, key, request.id, status))
                    }
                  >
                    {STATUS_LABELS[status]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {canAssign && (
            <div className="action-row">
              <label className="action-label" htmlFor="assign-agent">
                Affecter à
              </label>
              <div className="btn-group">
                <select
                  id="assign-agent"
                  value={agentId}
                  onChange={(e) => setAgentId(e.target.value)}
                >
                  {agents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.displayName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={pending || agentId === ''}
                  onClick={() =>
                    void command.run((key) => api.assign(actor.id, key, request.id, agentId))
                  }
                >
                  Affecter
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {pending && (
        <p className="saving" aria-live="polite">
          <span className="spinner" aria-hidden="true" /> Enregistrement…
        </p>
      )}
      {command.state.status === 'error' && (
        <ErrorMessage error={command.state.error} onRetry={command.retry} />
      )}

      {request.internalNotes !== null && (
        <div className="notes">
          <h3>
            🔒 Notes internes <span className="count">{request.internalNotes.length}</span>
          </h3>
          {request.internalNotes.length === 0 && <p className="muted">Aucune note.</p>}
          <ul className="timeline">
            {request.internalNotes.map((n) => (
              <li key={n.id}>
                <span className="avatar avatar-small" aria-hidden="true">
                  {initials(nameOf(n.authorId) ?? n.authorId)}
                </span>
                <div>
                  <p className="note-meta">
                    <strong>{nameOf(n.authorId)}</strong> · {timeAgo(n.createdAt)}
                  </p>
                  <p>{n.body}</p>
                </div>
              </li>
            ))}
          </ul>
          {canNote && (
            <form onSubmit={addNote} className="note-form">
              <label className="sr-only" htmlFor="new-note">
                Nouvelle note interne
              </label>
              <input
                id="new-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ajouter une note visible des agents seulement…"
              />
              <button type="submit" className="btn btn-secondary" disabled={pending}>
                Ajouter
              </button>
            </form>
          )}
        </div>
      )}

      {request.internalNotes === null && canNote && (
        <form onSubmit={addNote} className="note-form">
          <label className="sr-only" htmlFor="new-note">
            Nouvelle note interne
          </label>
          <input id="new-note" value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="submit" className="btn btn-secondary" disabled={pending}>
            Ajouter
          </button>
        </form>
      )}
    </section>
  );
}
