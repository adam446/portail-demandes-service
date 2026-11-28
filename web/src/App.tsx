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
import { CATEGORY_LABELS, ROLE_LABELS, STATUS_LABELS } from './labels';

type ListState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; requests: RequestView[] };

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
  const agents = actors.filter((a) => a.role === 'AGENT');

  return (
    <div className="layout">
      <header>
        <h1>Portail de demandes de service</h1>
        <label>
          Connecté en tant que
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
      </header>

      {actorsError && <ErrorMessage error={actorsError} onRetry={loadActors} />}

      <main>
        <div className="column">
          <CreateRequestForm
            api={api}
            actorId={actorId}
            onCreated={(request) => {
              setSelectedId(request.id);
              void loadList();
            }}
          />

          <section className="card" aria-label="Demandes">
            <h2>Demandes</h2>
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

            {list.status === 'loading' && <p aria-busy="true">Chargement…</p>}
            {list.status === 'error' && <ErrorMessage error={list.error} onRetry={loadList} />}
            {list.status === 'ready' && list.requests.length === 0 && (
              <p className="muted">Aucune demande.</p>
            )}
            {list.status === 'ready' && list.requests.length > 0 && (
              <ul className="request-list">
                {list.requests.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      className={r.id === selectedId ? 'selected' : ''}
                      onClick={() => setSelectedId(r.id)}
                    >
                      <span className={`badge badge-${r.status}`}>{STATUS_LABELS[r.status]}</span>
                      <span>
                        {r.id} — {r.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="column">
          {selectedId && actor ? (
            <RequestDetail
              key={`${selectedId}-${actorId}`}
              api={api}
              actor={actor}
              agents={agents}
              requestId={selectedId}
              showAllActions={showAllActions}
              onChanged={() => void loadList()}
            />
          ) : (
            <section className="card muted">Sélectionnez une demande.</section>
          )}
          <DemoPanel
            api={api}
            showAllActions={showAllActions}
            onShowAllActionsChange={setShowAllActions}
          />
        </div>
      </main>
    </div>
  );
}
