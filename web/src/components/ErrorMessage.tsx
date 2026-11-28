import type { ApiError } from '../api';

interface Props {
  error: ApiError;
  onRetry?: () => void;
}

function describe(error: ApiError): { tone: string; icon: string; title: string } {
  switch (error.status) {
    case 403:
      return { tone: 'forbidden', icon: '⛔', title: 'Accès refusé.' };
    case 401:
      return { tone: 'forbidden', icon: '🔒', title: 'Non identifié.' };
    case 503:
    case 0:
      return { tone: 'unavailable', icon: '📡', title: 'Service indisponible.' };
    case 404:
      return { tone: 'neutral', icon: '🔍', title: 'Introuvable.' };
    default:
      return { tone: 'danger', icon: '⚠️', title: 'Action refusée.' };
  }
}

/** Affiche une erreur de façon compréhensible selon sa nature. */
export function ErrorMessage({ error, onRetry }: Props) {
  const { tone, icon, title } = describe(error);
  const canRetry = onRetry && (error.status === 503 || error.status === 0);

  return (
    <div role="alert" className={`alert alert-${tone}`}>
      <span className="alert-icon" aria-hidden="true">
        {icon}
      </span>
      <p className="alert-text">
        <strong>{title}</strong> {error.message}
      </p>
      {canRetry && (
        <button type="button" className="btn btn-small btn-ghost" onClick={onRetry}>
          Réessayer
        </button>
      )}
    </div>
  );
}
