import type { Category, Status } from './api';

export const STATUS_LABELS: Record<Status, string> = {
  NEW: 'Nouvelle',
  ASSIGNED: 'Affectée',
  IN_PROGRESS: 'En cours',
  RESOLVED: 'Résolue',
  CLOSED: 'Fermée',
};

export const CATEGORY_LABELS: Record<Category, string> = {
  IT_PROBLEM: 'Problème informatique',
  ACCESS: "Demande d'accès",
  HARDWARE: 'Matériel',
  INCIDENT: 'Incident',
  QUESTION: 'Question générale',
};

export const ROLE_LABELS: Record<string, string> = {
  EMPLOYEE: 'Employé',
  AGENT: 'Agent',
  SUPERVISOR: 'Superviseur',
};
