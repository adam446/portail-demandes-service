// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type Actor, type ApiClient, type RequestView } from '../../web/src/api';
import { App } from '../../web/src/App';

afterEach(cleanup);

const actors: Actor[] = [
  { id: 'employee-1', role: 'EMPLOYEE', displayName: 'Employé 1' },
  { id: 'agent-17', role: 'AGENT', displayName: 'Agent 17' },
  { id: 'supervisor-1', role: 'SUPERVISOR', displayName: 'Superviseur 1' },
];

const resolved: RequestView = {
  id: 'REQ-1001',
  dataOwner: 'service-requests',
  title: 'VPN',
  description: 'Le VPN ne se connecte pas.',
  category: 'IT_PROBLEM',
  status: 'RESOLVED',
  requesterId: 'employee-1',
  assigneeId: 'agent-17',
  internalNotes: [],
  createdAt: '2026-11-28T10:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
};

/** Faux client : remplace l'adaptateur HTTP (même contrat ApiClient). */
function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  return {
    listActors: vi.fn().mockResolvedValue(actors),
    listRequests: vi.fn().mockResolvedValue([resolved]),
    getRequest: vi.fn().mockResolvedValue(resolved),
    createRequest: vi.fn(),
    assign: vi.fn(),
    changeStatus: vi.fn(),
    addNote: vi.fn(),
    getPersistenceMode: vi.fn().mockResolvedValue('none'),
    setPersistenceMode: vi.fn(),
    ...overrides,
  };
}

const unavailable = new ApiError(
  503,
  'DEPENDENCY_UNAVAILABLE',
  'Le service « persistance » est temporairement indisponible.',
);

describe('Interface : affichage des erreurs', () => {
  it('affiche « Service indisponible » quand la liste ne peut pas être chargée, puis réessaie', async () => {
    const listRequests = vi
      .fn()
      .mockRejectedValueOnce(unavailable)
      .mockResolvedValueOnce([resolved]);
    render(<App api={fakeApi({ listRequests })} />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Service indisponible');

    await userEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('button', { name: /VPN.*REQ-1001/ })).toBeInTheDocument();
  });

  it('affiche l’état de chargement pendant la requête', async () => {
    render(<App api={fakeApi({ listRequests: () => new Promise(() => {}) })} />);
    expect(await screen.findByText('Chargement…')).toBeInTheDocument();
  });

  it('affiche le message de validation du serveur pour une création invalide', async () => {
    const createRequest = vi
      .fn()
      .mockRejectedValue(new ApiError(400, 'VALIDATION_ERROR', 'Le titre ne peut pas être vide.'));
    render(<App api={fakeApi({ createRequest })} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Créer la demande' }));

    const form = screen.getByRole('form', { name: 'Nouvelle demande' });
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'Le titre ne peut pas être vide.',
    );
  });

  it('affiche « Accès refusé » quand le serveur refuse une action (403)', async () => {
    const user = userEvent.setup();
    const changeStatus = vi
      .fn()
      .mockRejectedValue(
        new ApiError(403, 'FORBIDDEN', 'Seul un superviseur peut fermer une demande.'),
      );
    render(<App api={fakeApi({ changeStatus })} />);

    // Agent 17, mode « toutes les actions » : le bouton Fermée apparaît, le serveur refuse.
    await user.selectOptions(await screen.findByLabelText('Connecté en tant que'), 'agent-17');
    await user.click(await screen.findByRole('button', { name: /REQ-1001/ }));
    await user.click(screen.getByLabelText(/Afficher toutes les actions/));
    await user.click(await screen.findByRole('button', { name: 'Fermée' }));

    const detail = screen.getByRole('region', { name: 'Demande REQ-1001' });
    expect(await within(detail).findByRole('alert')).toHaveTextContent(
      'Accès refusé. Seul un superviseur peut fermer une demande.',
    );
  });

  it('cache le bouton « Fermée » à un agent (confort seulement, le serveur protège)', async () => {
    const user = userEvent.setup();
    render(<App api={fakeApi()} />);

    await user.selectOptions(await screen.findByLabelText('Connecté en tant que'), 'agent-17');
    await user.click(await screen.findByRole('button', { name: /REQ-1001/ }));

    await screen.findByRole('button', { name: 'En cours' });
    expect(screen.queryByRole('button', { name: 'Fermée' })).not.toBeInTheDocument();
  });

  it('« Réessayer » renvoie la commande avec la même clé d’idempotence', async () => {
    const user = userEvent.setup();
    const createRequest = vi
      .fn()
      .mockRejectedValueOnce(unavailable)
      .mockResolvedValueOnce({ ...resolved, id: 'REQ-1002', status: 'NEW' });
    render(<App api={fakeApi({ createRequest })} />);

    await user.type(await screen.findByLabelText('Titre'), 'Écran');
    await user.type(screen.getByLabelText('Description'), 'Noir');
    await user.click(screen.getByRole('button', { name: 'Créer la demande' }));
    const form = screen.getByRole('form', { name: 'Nouvelle demande' });
    await user.click(await within(form).findByRole('button', { name: 'Réessayer' }));

    await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(2));
    const firstKey = createRequest.mock.calls[0]?.[1];
    const secondKey = createRequest.mock.calls[1]?.[1];
    expect(firstKey).toBeTruthy();
    expect(secondKey).toBe(firstKey);
  });
});
