import { useState, type FormEvent } from 'react';
import type { ApiClient, Category, RequestView } from '../api';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../labels';
import { useCommand } from '../use-command';
import { ErrorMessage } from './ErrorMessage';

interface Props {
  api: ApiClient;
  actorId: string;
  onCreated: (request: RequestView) => void;
}

export function CreateRequestForm({ api, actorId, onCreated }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Category>('IT_PROBLEM');
  const command = useCommand<RequestView>((request) => {
    setTitle('');
    setDescription('');
    onCreated(request);
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    // Pas de validation bloquante ici : c'est le serveur qui fait foi.
    void command.run((key) => api.createRequest(actorId, key, { title, description, category }));
  }

  const pending = command.state.status === 'pending';

  return (
    <form className="card" onSubmit={submit} aria-label="Nouvelle demande">
      <div className="card-header">
        <h2>Nouvelle demande</h2>
      </div>
      <label className="field">
        <span>Titre</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder="Ex. Le VPN ne se connecte pas"
        />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Décrivez le problème ou le besoin"
        />
      </label>
      <label className="field">
        <span>Catégorie</span>
        <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {CATEGORY_ICONS[value as Category]} {label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="btn btn-primary btn-block" disabled={pending}>
        {pending ? 'Envoi…' : 'Créer la demande'}
      </button>
      {command.state.status === 'error' && (
        <ErrorMessage error={command.state.error} onRetry={command.retry} />
      )}
    </form>
  );
}
