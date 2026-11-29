# Structure du code

Ce guide explique comment le code est rangé et où chercher quand on doit faire une modification.

## Les 3 couches

| Couche         | Dossier            | Rôle                                                                             |
| -------------- | ------------------ | -------------------------------------------------------------------------------- |
| 🧠 Domaine     | `src/domain/`      | Les règles métier : états permis, champs obligatoires, demande fermée immuable   |
| 🎯 Application | `src/application/` | Les opérations : charger, vérifier les droits, appliquer la règle, sauvegarder   |
| 🔌 Adaptateurs | `src/adapters/`    | La technique : le web (Express), le stockage, la liste des utilisateurs, l'heure |

**Règle de dépendance : les flèches vont vers l'intérieur.**

```
adapters  →  application  →  domain
(technique)   (opérations)     (règles)
```

- `domain` ne dépend de rien : il n'utilise ni Express ni base de données.
- `application` dépend du domaine, mais pas de la technique.
- `adapters` peut dépendre de tout.

Deux gardiens protègent cette règle :

- `eslint.config.js` interdit d'importer `express`, `react`, `zod`, etc. ainsi que les adaptateurs dans `domain` et `application`;
- `tests/architecture/dependencies.test.ts` échoue si une dépendance interdite apparaît.

## `src/application/` : les opérations

```
application/
├── use-cases/              une opération = un fichier
│   ├── create-request.ts      créer une demande
│   ├── get-request.ts         voir une demande
│   ├── list-requests.ts       lister (un employé ne voit que les siennes)
│   ├── assign-request.ts      affecter à un agent (superviseur seulement)
│   ├── change-status.ts       changer l'état
│   ├── add-internal-note.ts   ajouter une note interne
│   └── resolve-actor.ts       identifier l'utilisateur (X-Actor-Id → rôle)
│
├── authorization.ts        qui a le droit de faire quoi
├── views.ts                ce qu'on renvoie (notes internes cachées à l'employé)
├── idempotency.ts          commande reçue deux fois → réponse rejouée
├── ports.ts                les interfaces dont l'application a besoin
└── errors.ts               non identifié, accès refusé, introuvable, clé réutilisée, indisponible
```

Un cas d'utilisation suit toujours la même recette. Exemple avec `change-status.ts` :

1. charger la demande;
2. vérifier les droits (`authorization.ts`);
3. appliquer la règle (domaine);
4. sauvegarder, le tout dans une transaction.

`ports.ts` décrit **ce dont** l'application a besoin (« sauvegarder une demande »), sans dire **comment**. Le « comment » se trouve dans les adaptateurs.

## `src/adapters/` : la technique

```
adapters/
├── http/                   la porte d'entrée web
│   ├── app.ts                 les routes : POST /api/requests, …/status, …/notes
│   ├── schemas.ts             vérifie la forme du JSON (zod) → 400
│   ├── error-mapping.ts       traduit une erreur en code HTTP (401, 403, 404, 409, 503)
│   └── demo-router.ts         simulation de panne pour la démo
│
├── persistence/in-memory/  le stockage
│   ├── in-memory-database.ts           les tables et la simulation de panne
│   ├── in-memory-request-repository.ts sauvegarde et charge les demandes
│   ├── in-memory-idempotency-store.ts  mémorise les réponses déjà données
│   └── in-memory-unit-of-work.ts       la transaction : tout ou rien
│
├── identity/
│   └── in-memory-actor-directory.ts    les utilisateurs de démo
│
└── system.ts               l'horloge et les identifiants (REQ-1001, NOTE-1…)
```

## Ports et adaptateurs

Chaque port est branché sur un adaptateur dans `src/composition.ts`, le seul endroit qui assemble les pièces.

| Port (`application/ports.ts`) | Adaptateur                                              |
| ----------------------------- | ------------------------------------------------------- |
| `RequestRepository`           | `persistence/in-memory/in-memory-request-repository.ts` |
| `IdempotencyStore`            | `persistence/in-memory/in-memory-idempotency-store.ts`  |
| `UnitOfWork`                  | `persistence/in-memory/in-memory-unit-of-work.ts`       |
| `ActorDirectory`              | `identity/in-memory-actor-directory.ts`                 |
| `Clock`, `IdGenerator`        | `system.ts`                                             |

Pour passer à PostgreSQL, on ajoute un dossier `persistence/postgres/` qui implémente les mêmes ports, puis on change le branchement dans `composition.ts`. Les cas d'utilisation et le domaine ne changent pas.

## Le chemin d'une requête

Exemple : `POST /api/requests/REQ-1001/status`.

```
http/app.ts
  → http/schemas.ts           le JSON a-t-il la bonne forme ?        400
  → use-cases/resolve-actor   qui es-tu ?                            401
  → idempotency.ts            commande déjà reçue ?          rejeu ou 409
  → use-cases/change-status   la demande existe-t-elle ?             404
      → authorization.ts      as-tu le droit ?                       403
      → domain                la transition est-elle permise ?       409
      → persistence           sauvegarder dans la transaction        503
  → http/error-mapping.ts     erreur → code HTTP
```

## Où chercher pour une modification

| La modification touche…             | Fichier                                            | Test                          |
| ----------------------------------- | -------------------------------------------------- | ----------------------------- |
| une règle (état, champ obligatoire) | `src/domain/service-request.ts`                    | `tests/domain/`               |
| un droit (qui peut faire quoi)      | `src/application/authorization.ts`                 | `tests/application/`          |
| ce qu'on montre ou cache            | `src/application/views.ts`                         | `tests/application/`          |
| le doublon d'une commande           | `src/application/idempotency.ts`                   | `tests/application/`          |
| la forme du JSON ou un code HTTP    | `src/adapters/http/schemas.ts`, `error-mapping.ts` | `tests/adapters/http.test.ts` |
| le stockage ou une panne            | `src/adapters/persistence/in-memory/`              | `tests/adapters/`             |
| ce que l'écran affiche              | `web/src/`                                         | `tests/ui/`                   |
