import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  type Actor,
  type ApiClient,
  type RequestFilter,
  type RequestView,
  type Status,
} from './api';
import { CreateRequestForm } from './components/CreateRequestForm';
import { DemoPanel } from './components/DemoPanel';
import { ErrorMessage } from './components/ErrorMessage';
import { RequestDetail } from './components/RequestDetail';
import {
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  initials,
  timeAgo,
} from './labels';

type ListState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; requests: RequestView[] };

const ROLE_HINTS: Record<string, string> = {
  EMPLOYEE: 'Vous voyez uniquement vos propres demandes.',
  AGENT: 'Vous traitez les demandes qui vous sont affectées.',
  SUPERVISOR: 'Vous affectez et fermez les demandes.',
};

export function App({ api }: { api: ApiClient }) {
  const [actors, setActors] = useState<Actor[]>([]);
  const [actorsError, setActorsError] = useState<ApiError | null>(null);
  const [actorId, setActorId] = useState('employee-1');
  const [filter, setFilter] = useState<RequestFilter>({});
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAllActions, setShowAllActions] = useState(false);

  const loadActors = useCallback(() => {
    setActorsError(null);
    api
      .listActors()
      .then(setActors, (error: unknown) =>
        setActorsError(
          error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', String(error)),
        ),
      );
  }, [api]);

  useEffect(loadActors, [loadActors]);

  const loadList = useCallback(async () => {
    setList({ status: 'loading' });
    try {
      setList({ status: 'ready', requests: await api.listRequests(actorId, filter) });
    } catch (error) {
      setList({
        status: 'error',
        error: error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', 'Erreur inattendue.'),
      });
    }
  }, [api, actorId, filter]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const actor = actors.find((a) => a.id === actorId);
  const nameOf = (id: string | null) =>
    id === null ? null : (actors.find((a) => a.id === id)?.displayName ?? id);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-logo" aria-hidden="true">
            ✦
          </span>
          <div>
            <h1>Portail de demandes de service</h1>
            <p className="brand-sub">Suivi des demandes informatiques, d’accès et de matériel</p>
          </div>
        </div>
        <div className="user-switch">
          {actor && (
            <span className={`avatar role-${actor.role}`} aria-hidden="true">
              {initials(actor.displayName)}
            </span>
          )}
          <label>
            <span className="user-switch-label">Connecté en tant que</span>
            <select
              value={actorId}
              onChange={(e) => {
                setActorId(e.target.value);
                setSelectedId(null);
              }}
            >
              {actors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName} ({ROLE_LABELS[a.role]})
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="container">
        {actor && (
          <p className={`role-banner role-${actor.role}`}>
            <strong>{ROLE_LABELS[actor.role]}</strong> · {ROLE_HINTS[actor.role]}
          </p>
        )}

        {actorsError && <ErrorMessage error={actorsError} onRetry={loadActors} />}

        <main className="grid">
          <div className="column">
            <section className="card" aria-label="Demandes">
              <div className="card-header">
                <h2>
                  Demandes
                  {list.status === 'ready' && <span className="count">{list.requests.length}</span>}
                </h2>
                <div className="filters">
                  <select
                    aria-label="Filtrer par état"
                    value={filter.status ?? ''}
                    onChange={(e) =>
                      setFilter({ ...filter, status: (e.target.value || undefined) as Status })
                    }
                  >
                    <option value="">Tous les états</option>
                    {Object.entries(STATUS_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filtrer par catégorie"
                    value={filter.category ?? ''}
                    onChange={(e) =>
                      setFilter({
                        ...filter,
                        category: (e.target.value || undefined) as RequestFilter['category'],
                      })
                    }
                  >
                    <option value="">Toutes les catégories</option>
                    {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {list.status === 'loading' && (
                <div aria-busy="true">
                  <div className="skeleton skeleton-row" />
                  <div className="skeleton skeleton-row" />
                  <p className="sr-only">Chargement…</p>
                </div>
              )}
              {list.status === 'error' && <ErrorMessage error={list.error} onRetry={loadList} />}
              {list.status === 'ready' && list.requests.length === 0 && (
                <div className="empty">
                  <span aria-hidden="true">📭</span>
                  <p>Aucune demande pour ce filtre.</p>
                </div>
              )}
              {list.status === 'ready' && list.requests.length > 0 && (
                <ul className="request-list">
                  {list.requests.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        className={`request-item ${r.id === selectedId ? 'selected' : ''}`}
                        aria-pressed={r.id === selectedId}
                        onClick={() => setSelectedId(r.id)}
                      >
                        <span className="category-icon small" aria-hidden="true">
                          {CATEGORY_ICONS[r.category]}
                        </span>
                        <span className="request-main">
                          <span className="request-title">{r.title}</span>
                          <span className="request-meta">
                            {r.id} · {nameOf(r.requesterId)}
                            {r.assigneeId && <> → {nameOf(r.assigneeId)}</>} ·{' '}
                            {timeAgo(r.updatedAt)}
                          </span>
                        </span>
                        <span className={`badge badge-${r.status}`}>{STATUS_LABELS[r.status]}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <CreateRequestForm
              api={api}
              actorId={actorId}
              onCreated={(request) => {
                setSelectedId(request.id);
                void loadList();
              }}
            />
          </div>

          <div className="column">
            {selectedId && actor ? (
              <RequestDetail
                key={`${selectedId}-${actorId}`}
                api={api}
                actor={actor}
                actors={actors}
                requestId={selectedId}
                showAllActions={showAllActions}
                onChanged={() => void loadList()}
              />
            ) : (
              <section className="card empty">
                <span aria-hidden="true">👈</span>
                <p>Sélectionnez une demande pour voir son détail.</p>
              </section>
            )}
            <DemoPanel
              api={api}
              showAllActions={showAllActions}
              onShowAllActionsChange={setShowAllActions}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
