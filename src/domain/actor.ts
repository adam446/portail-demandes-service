/** Rôles connus du portail. */
export const ROLES = ['EMPLOYEE', 'AGENT', 'SUPERVISOR'] as const;
export type Role = (typeof ROLES)[number];

/** Personne qui exécute une opération. Son identité est établie hors du domaine. */
export interface Actor {
  readonly id: string;
  readonly role: Role;
  readonly displayName: string;
}
