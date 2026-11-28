import type { Container } from './composition';

/** Quelques demandes pour que la démonstration ne commence pas vide. */
export async function seedDemoData({ useCases, directory }: Container): Promise<void> {
  const find = async (id: string) => {
    const actor = await directory.findById(id);
    if (actor === null) throw new Error(`Utilisateur de démo manquant : ${id}`);
    return actor;
  };
  const employee1 = await find('employee-1');
  const employee2 = await find('employee-2');
  const supervisor = await find('supervisor-1');
  const agent = await find('agent-17');

  const vpn = await useCases.createRequest.execute(employee1, {
    title: 'VPN ne se connecte pas',
    description: 'Depuis ce matin, le VPN affiche « délai dépassé » en télétravail.',
    category: 'IT_PROBLEM',
    idempotencyKey: 'seed-1',
  });
  await useCases.createRequest.execute(employee1, {
    title: 'Accès au dossier Finances',
    description: 'J’ai besoin d’un accès en lecture au dossier partagé Finances.',
    category: 'ACCESS',
    idempotencyKey: 'seed-2',
  });
  const screen = await useCases.createRequest.execute(employee2, {
    title: 'Deuxième écran',
    description: 'Demande d’un deuxième écran pour le poste 214.',
    category: 'HARDWARE',
    idempotencyKey: 'seed-3',
  });

  await useCases.assignRequest.execute(supervisor, {
    requestId: vpn.value.id,
    agentId: agent.id,
    idempotencyKey: 'seed-4',
  });
  await useCases.changeStatus.execute(agent, {
    requestId: vpn.value.id,
    newStatus: 'IN_PROGRESS',
    idempotencyKey: 'seed-5',
  });
  await useCases.addInternalNote.execute(agent, {
    requestId: vpn.value.id,
    body: 'Certificat VPN expiré sur le poste. Renouvellement en cours.',
    idempotencyKey: 'seed-6',
  });
  await useCases.assignRequest.execute(supervisor, {
    requestId: screen.value.id,
    agentId: agent.id,
    idempotencyKey: 'seed-7',
  });
}
