/**
 * Client du contrat HTTP public. L'interface ne connaît que ce contrat :
 * ni le domaine, ni le stockage.
 */
import type { RequestView } from '../../src/application/views';
import type { Actor } from '../../src/domain/actor';
import type { Category, Status } from '../../src/domain/service-request';

export type { Actor, Category, RequestView, Status };

export interface RequestFilter {
  status?: Status;
  category?: Category;
  assigneeId?: string;
}

/** Erreur renvoyée par l'API (ou réseau injoignable : status = 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ApiClient {
  listActors(): Promise<Actor[]>;
  listRequests(actorId: string, filter: RequestFilter): Promise<RequestView[]>;
  getRequest(actorId: string, id: string): Promise<RequestView>;
  createRequest(
    actorId: string,
    key: string,
    body: { title: string; description: string; category: Category },
  ): Promise<RequestView>;
  assign(actorId: string, key: string, id: string, agentId: string): Promise<RequestView>;
  changeStatus(actorId: string, key: string, id: string, newStatus: Status): Promise<RequestView>;
  addNote(actorId: string, key: string, id: string, body: string): Promise<RequestView>;
  getPersistenceMode(): Promise<string>;
  setPersistenceMode(mode: string): Promise<string>;
}

async function call<T>(
  path: string,
  options: { method?: string; actorId?: string; key?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.actorId !== undefined) headers['X-Actor-Id'] = options.actorId;
  if (options.key !== undefined) headers['Idempotency-Key'] = options.key;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Le serveur est injoignable.');
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'UNKNOWN_ERROR',
      error?.message ?? `Erreur ${response.status}`,
    );
  }
  return payload as T;
}

export const httpApi: ApiClient = {
  listActors: () => call('/actors'),
  listRequests: (actorId, filter) => {
    const params = new URLSearchParams(
      Object.entries(filter).filter((entry): entry is [string, string] => Boolean(entry[1])),
    );
    const query = params.toString();
    return call(`/requests${query ? `?${query}` : ''}`, { actorId });
  },
  getRequest: (actorId, id) => call(`/requests/${encodeURIComponent(id)}`, { actorId }),
  createRequest: (actorId, key, body) => call('/requests', { method: 'POST', actorId, key, body }),
  assign: (actorId, key, id, agentId) =>
    call(`/requests/${encodeURIComponent(id)}/assignment`, {
      method: 'POST',
      actorId,
      key,
      body: { agentId },
    }),
  changeStatus: (actorId, key, id, newStatus) =>
    call(`/requests/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      actorId,
      key,
      body: { newStatus },
    }),
  addNote: (actorId, key, id, body) =>
    call(`/requests/${encodeURIComponent(id)}/notes`, {
      method: 'POST',
      actorId,
      key,
      body: { body },
    }),
  getPersistenceMode: async () => (await call<{ mode: string }>('/_demo/persistence')).mode,
  setPersistenceMode: async (mode) =>
    (await call<{ mode: string }>('/_demo/persistence', { method: 'POST', body: { mode } })).mode,
};
