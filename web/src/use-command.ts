import { useCallback, useRef, useState } from 'react';
import { ApiError } from './api';

export type CommandState =
  { status: 'idle' } | { status: 'pending' } | { status: 'error'; error: ApiError };

function newKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

/**
 * Exécute une commande avec une clé d'idempotence.
 * « Réessayer » réutilise la MÊME clé : si la première tentative avait en fait
 * réussi (réponse perdue), le serveur rejoue la réponse au lieu de refaire l'action.
 */
export function useCommand<T>(onSuccess?: (value: T) => void) {
  const [state, setState] = useState<CommandState>({ status: 'idle' });
  const last = useRef<{ key: string; action: (key: string) => Promise<T> } | null>(null);

  const execute = useCallback(
    async (key: string, action: (key: string) => Promise<T>) => {
      last.current = { key, action };
      setState({ status: 'pending' });
      try {
        const value = await action(key);
        last.current = null;
        setState({ status: 'idle' });
        onSuccess?.(value);
      } catch (error) {
        setState({
          status: 'error',
          error:
            error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', 'Erreur inattendue.'),
        });
      }
    },
    [onSuccess],
  );

  const run = useCallback(
    (action: (key: string) => Promise<T>) => execute(newKey(), action),
    [execute],
  );

  const retry = useCallback(() => {
    if (last.current !== null) {
      void execute(last.current.key, last.current.action);
    }
  }, [execute]);

  const reset = useCallback(() => setState({ status: 'idle' }), []);

  return { state, run, retry, reset };
}
