import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, type Actor, type ApiClient, type RequestView, type Status } from '../api';
import { CATEGORY_LABELS, STATUS_LABELS } from '../labels';
import { useCommand } from '../use-command';
import { ErrorMessage } from './ErrorMessage';

interface Props {
  api: ApiClient;
  actor: Actor;
  agents: Actor[];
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

export function RequestDetail({ api, actor, agents, requestId, showAllActions, onChanged }: Props) {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [agentId, setAgentId] = useState(agents[0]?.id ?? '');
  const [note, setNote] = useState('');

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
        <p>Chargement de la demande…</p>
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

  function addNote(event: FormEvent) {
    event.preventDefault();
    void command.run((key) => api.addNote(actor.id, key, request.id, note));
  }

  return (
    <section className="card" aria-label={`Demande ${request.id}`}>
      <h2>
        {request.id} — {request.title}
      </h2>
      <p className={`badge badge-${request.status}`}>{STATUS_LABELS[request.status]}</p>
      <dl>
        <dt>Catégorie</dt>
        <dd>{CATEGORY_LABELS[request.category]}</dd>
        <dt>Demandeur</dt>
        <dd>{request.requesterId}</dd>
        <dt>Agent</dt>
        <dd>{request.assigneeId ?? '— non affectée —'}</dd>
        <dt>Propriétaire des données</dt>
        <dd>{request.dataOwner}</dd>
      </dl>
      <p className="description">{request.description}</p>

      {transitions.length > 0 && (
        <div className="actions">
          <span>Changer l’état :</span>
          {transitions.map((status) => (
            <button
              key={status}
              type="button"
              disabled={pending}
              onClick={() =>
                void command.run((key) => api.changeStatus(actor.id, key, request.id, status))
              }
            >
              {STATUS_LABELS[status]}
            </button>
          ))}
        </div>
      )}

      {canAssign && (
        <div className="actions">
          <label>
            Affecter à
            <select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.displayName}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={pending || agentId === ''}
            onClick={() =>
              void command.run((key) => api.assign(actor.id, key, request.id, agentId))
            }
          >
            Affecter
          </button>
        </div>
      )}

      {pending && <p aria-live="polite">Enregistrement…</p>}
      {command.state.status === 'error' && (
        <ErrorMessage error={command.state.error} onRetry={command.retry} />
      )}

      {request.internalNotes !== null && (
        <div className="notes">
          <h3>Notes internes</h3>
          {request.internalNotes.length === 0 && <p className="muted">Aucune note.</p>}
          <ul>
            {request.internalNotes.map((n) => (
              <li key={n.id}>
                <span className="muted">{n.authorId} :</span> {n.body}
              </li>
            ))}
          </ul>
        </div>
      )}

      {canNote && (
        <form onSubmit={addNote} className="actions">
          <label>
            Nouvelle note interne
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="submit" disabled={pending}>
            Ajouter
          </button>
        </form>
      )}
    </section>
  );
}
