import type { Category, Status } from './api';

export const STATUS_LABELS: Record<Status, string> = {
  NEW: 'Nouvelle',
  ASSIGNED: 'Affectée',
  IN_PROGRESS: 'En cours',
  RESOLVED: 'Résolue',
  CLOSED: 'Fermée',
};

export const STATUS_ORDER: Status[] = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];

export const CATEGORY_LABELS: Record<Category, string> = {
  IT_PROBLEM: 'Problème informatique',
  ACCESS: "Demande d'accès",
  HARDWARE: 'Matériel',
  INCIDENT: 'Incident',
  QUESTION: 'Question générale',
};

export const CATEGORY_ICONS: Record<Category, string> = {
  IT_PROBLEM: '💻',
  ACCESS: '🔑',
  HARDWARE: '🖥️',
  INCIDENT: '🚨',
  QUESTION: '💬',
};

export const ROLE_LABELS: Record<string, string> = {
  EMPLOYEE: 'Employé',
  AGENT: 'Agent',
  SUPERVISOR: 'Superviseur',
};

const relative = new Intl.RelativeTimeFormat('fr-CA', { numeric: 'auto' });

/** « il y a 5 minutes », « hier »… */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return 'à l’instant';
}

/** Initiales pour l'avatar : « Agent 17 » → « A17 ». */
export function initials(displayName: string): string {
  const [first = '', ...rest] = displayName.split(' ');
  return (first.charAt(0) + rest.join('')).toUpperCase().slice(0, 3);
}
