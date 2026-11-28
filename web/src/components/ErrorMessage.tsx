import type { ApiError } from '../api';

interface Props {
  error: ApiError;
  onRetry?: () => void;
}

/** Affiche une erreur de façon compréhensible selon sa nature. */
export function ErrorMessage({ error, onRetry }: Props) {
  if (error.status === 403) {
    return (
      <div role="alert" className="alert alert-forbidden">
        <strong>Accès refusé.</strong> {error.message}
      </div>
    );
  }
  if (error.status === 401) {
    return (
      <div role="alert" className="alert alert-forbidden">
        <strong>Non identifié.</strong> {error.message}
      </div>
    );
  }
  if (error.status === 503 || error.status === 0) {
    return (
      <div role="alert" className="alert alert-unavailable">
        <strong>Service indisponible.</strong> {error.message}
        {onRetry && (
          <button type="button" onClick={onRetry}>
            Réessayer
          </button>
        )}
      </div>
    );
  }
  if (error.status === 404) {
    return (
      <div role="alert" className="alert">
        <strong>Introuvable.</strong> {error.message}
      </div>
    );
  }
  return (
    <div role="alert" className="alert">
      <strong>Action refusée.</strong> {error.message}
    </div>
  );
}
