import { useEffect, useState } from 'react';
import type { ApiClient } from '../api';

interface Props {
  api: ApiClient;
  showAllActions: boolean;
  onShowAllActionsChange: (value: boolean) => void;
}

const MODES = [
  { value: 'none', label: 'Disponible' },
  { value: 'unavailable', label: 'En panne' },
  { value: 'idempotency-write', label: 'Panne à mi-transaction' },
];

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
    <aside className="card demo" aria-label="Outils de démonstration">
      <div className="card-header">
        <h2>🧪 Démo</h2>
        {mode !== null && (
          <span className={`pill ${mode === 'none' ? 'pill-ok' : 'pill-down'}`}>
            <span className="dot" aria-hidden="true" />
            Persistance : {MODES.find((m) => m.value === mode)?.label}
          </span>
        )}
      </div>
      <label className="toggle">
        <input
          type="checkbox"
          checked={showAllActions}
          onChange={(e) => onShowAllActionsChange(e.target.checked)}
        />
        <span>Afficher toutes les actions (tester les refus du serveur)</span>
      </label>
      {mode !== null && (
        <label className="field">
          <span>Persistance</span>
          <select value={mode} onChange={(e) => void change(e.target.value)}>
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </aside>
  );
}
