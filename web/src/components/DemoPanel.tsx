import { useEffect, useState } from 'react';
import type { ApiClient } from '../api';

interface Props {
  api: ApiClient;
  showAllActions: boolean;
  onShowAllActionsChange: (value: boolean) => void;
}

/** Outils pour la démonstration en classe. */
export function DemoPanel({ api, showAllActions, onShowAllActionsChange }: Props) {
  const [mode, setMode] = useState<string | null>(null);

  useEffect(() => {
    api.getPersistenceMode().then(setMode, () => setMode(null));
  }, [api]);

  async function change(next: string) {
    setMode(await api.setPersistenceMode(next));
  }

  return (
    <aside className="card demo">
      <h2>Démo</h2>
      <label className="inline">
        <input
          type="checkbox"
          checked={showAllActions}
          onChange={(e) => onShowAllActionsChange(e.target.checked)}
        />
        Afficher toutes les actions (tester les refus du serveur)
      </label>
      {mode !== null && (
        <label>
          Persistance
          <select value={mode} onChange={(e) => void change(e.target.value)}>
            <option value="none">Disponible</option>
            <option value="unavailable">En panne</option>
            <option value="idempotency-write">Panne à mi-transaction</option>
          </select>
        </label>
      )}
    </aside>
  );
}
