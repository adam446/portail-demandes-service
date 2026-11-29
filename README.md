# Portail de demandes de service

[![CI](https://github.com/adam446/portail-demandes-service/actions/workflows/ci.yml/badge.svg)](https://github.com/adam446/portail-demandes-service/actions/workflows/ci.yml)

TP « Standards de développement et gouvernance d'architecture ». C'est un petit module
pour créer, consulter et traiter des demandes de service. Il est construit en
**architecture hexagonale** (ports et adaptateurs) en TypeScript : Express pour l'API,
React pour l'interface, Vitest pour les tests.

![Interface du portail](docs/captures/interface.png)

| Document                                                     | Livrable                |
| ------------------------------------------------------------ | ----------------------- |
| [docs/fiche-conception.md](docs/fiche-conception.md)         | 1. Fiche de conception  |
| [docs/diagramme.md](docs/diagramme.md)                       | Diagramme de frontières |
| [docs/contrats.md](docs/contrats.md)                         | 2. Contrats             |
| `src/`, `web/`                                               | 3. Implémentation       |
| `tests/`, [docs/resultats-tests.md](docs/resultats-tests.md) | 4. Vérification         |
| [docs/adr/0001-idempotence.md](docs/adr/0001-idempotence.md) | 5. ADR                  |
| [Guide de démonstration](#démonstration)                     | 6. Démonstration        |
| `.github/workflows/ci.yml` + [Pipeline CI](#pipeline-ci)     | 7. Versionnement et CI  |

Versions PDF des documents (mêmes contenus que les fichiers Markdown) : [docs/pdf/](docs/pdf/).

## Démarrer

Prérequis : Node.js 22 ou plus récent.

```bash
npm install
npm run dev        # API sur http://localhost:4000, interface sur http://localhost:5173
```

Ouvrir http://localhost:5173 et choisir un utilisateur dans « Connecté en tant que ».
Des demandes d'exemple sont créées au démarrage.

Version compilée : `npm run build && npm start` sert l'interface et l'API sur http://localhost:4000.

| Variable     | Défaut | Effet                                                           |
| ------------ | ------ | --------------------------------------------------------------- |
| `PORT`       | 4000   | Port de l'API                                                   |
| `DEMO`       | true   | Données d'exemple et routes `/api/_demo` (simulation de panne)  |
| `LATENCY_MS` | 300    | Latence simulée du stockage (pour voir les états de chargement) |

## Vérifications locales (les mêmes que la CI)

```bash
npm run check
```

Cette commande lance, dans l'ordre :

| Commande               | Vérifie                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm run format:check` | Formatage Prettier (`npm run format` corrige)                                                            |
| `npm run lint`         | ESLint, dont la **règle de dépendance** : le coeur n'importe ni Express, ni React, ni SQL, ni adaptateur |
| `npm test`             | Tous les tests Vitest                                                                                    |
| `npm run build`        | Vérification des types TypeScript et compilation de l'interface                                          |

## Structure

```
src/
  domain/                  Coeur : ServiceRequest, machine d'états, invariants, erreurs métier
  application/             Coeur : cas d'utilisation, ports, autorisation, idempotence, vues
    use-cases/             CreateRequest, GetRequest, ListRequests, AssignRequest, ChangeStatus, AddInternalNote
  adapters/
    http/                  Express : routes, validation d'interface (zod), erreurs → HTTP
    persistence/in-memory/ Stockage en mémoire, transaction (UnitOfWork), simulation de panne
    identity/              Annuaire d'utilisateurs simulé
  composition.ts           Composition explicite des dépendances
  main.ts                  Démarrage du serveur
web/src/                   Interface React (ne connaît que le contrat HTTP)
tests/                     domain/ · application/ · adapters/ · ui/ · architecture/
docs/                      Fiche, diagramme, contrats, ADR
```

Règle de dépendance : `adapters → application → domain`. Le domaine ne dépend de rien.
Détail fichier par fichier et où chercher pour une modification : [docs/structure-du-code.md](docs/structure-du-code.md).
Pour passer à PostgreSQL, il suffit d'écrire un adaptateur qui implémente
`RequestRepository`, `IdempotencyStore` et `UnitOfWork`, puis de le brancher dans
`composition.ts`.

## Tests

Résultats enregistrés : [docs/resultats-tests.md](docs/resultats-tests.md) (77 / 77 réussis).

| Exigence de l'énoncé              | Test(s)                                                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Création valide                   | `tests/domain` « crée une demande valide… », `tests/application` « création valide… », `tests/adapters/http` « 201… » |
| Création invalide                 | « refuse un champ title vide », « création invalide… », « 400 VALIDATION_ERROR… »                                     |
| Transition interdite              | « Machine d'états », « Transitions interdites », « 409 INVALID_TRANSITION… »                                          |
| Fermeture par un non-autorisé     | « un agent ne peut pas fermer », « 403 si un agent tente de fermer… »                                                 |
| Lecture d'une demande inexistante | « NotFoundError », « 404 pour une demande inexistante »                                                               |
| Répétition de la même commande    | « Répétition de la même commande (idempotence) », « même commande reçue deux fois… »                                  |
| Échec de la persistance           | « Échec de l'adaptateur de persistance », « 503 + Retry-After… »                                                      |
| Affichage d'une erreur (UI)       | `tests/ui` « Service indisponible… », « Accès refusé… », « message de validation… »                                   |
| Règle de dépendance               | `tests/architecture/dependencies.test.ts`                                                                             |

## Démonstration

**Parcours principal** (environ 5 minutes)

1. En **Employé 1** : créer une demande. Elle apparaît à l'état « Nouvelle ». Les notes internes ne sont pas affichées.
2. En **Superviseur 1** : ouvrir la demande et l'affecter à Agent 17.
3. En **Agent 17** : la passer « En cours », ajouter une note interne, puis la passer « Résolue ». Le bouton « Fermée » n'apparaît pas.
4. Cocher **« Afficher toutes les actions »** et cliquer sur « Fermée » : le serveur refuse (**Accès refusé**).
5. En **Superviseur 1** : fermer la demande.
6. Démo panneau : Persistance **« En panne »**, puis créer une demande : **Service indisponible**. Remettre « Disponible » et cliquer sur **Réessayer** : une seule demande est créée (même clé).

**Changements en direct possibles** : où intervenir

| Changement demandé                         | Frontière touchée                                                | Fichier(s)                                                | Tests                                                         |
| ------------------------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------- |
| La persistance devient indisponible        | Adaptateur → application → HTTP (déjà prévu)                     | `in-memory-database.ts`, `error-mapping.ts`               | « Échec de l'adaptateur… », « 503… »                          |
| Une commande est reçue deux fois           | Application (idempotence)                                        | `application/idempotency.ts`                              | « Répétition de la même commande »                            |
| Un agent ferme une demande `IN_PROGRESS`   | Autorisation + domaine (déjà bloqué deux fois)                   | `authorization.ts`, `service-request.ts`                  | « un agent ne peut pas fermer », « même un superviseur… »     |
| L'interface reçoit un champ supplémentaire | Contrat + adaptateur HTTP (+ domaine si c'est une donnée métier) | `http/schemas.ts`, `views.ts`, `docs/contrats.md`, `web/` | Test HTTP du nouveau champ, et un ancien client sans ce champ |
| Masquer les notes pour un rôle donné       | Application (politique d'autorisation)                           | `canViewInternalNotes` dans `authorization.ts`            | « notes internes retirées… »                                  |

## Pipeline CI

Fichier : [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (GitHub Actions).

- **Déclencheurs :** chaque `push` sur `main`, chaque pull request, et un lancement
  manuel (`workflow_dispatch`).
- **Contrôles, dans l'ordre :** installation (`npm ci`), formatage (Prettier), analyse
  statique (ESLint), tests (Vitest), build (types TypeScript et compilation de
  l'interface).
- **Blocage d'une modification défectueuse :** chaque étape renvoie un code d'erreur
  si elle échoue. Le pipeline s'arrête alors et passe au rouge. La branche `main` est
  **protégée** sur GitHub :
  - toute modification passe par une pull request, administrateur compris;
  - la vérification CI « Formatage, lint, tests, build » doit être verte, sur une
    branche à jour avec `main`, avant la fusion;
  - le force push et la suppression de `main` sont interdits.
- **Preuve que la CI bloque une régression :** la
  [pull request #1](https://github.com/adam446/portail-demandes-service/pull/1)
  introduit volontairement une régression : elle permet de fermer une demande
  `IN_PROGRESS`. La CI
  [échoue à l'étape « 4. Tests »](https://github.com/adam446/portail-demandes-service/actions/runs/46162712612),
  le build n'est pas exécuté et GitHub bloque la fusion. La pull request a été fermée
  sans être fusionnée.
- **Git et CI :** Git **conserve les versions** (historique, auteurs, différences),
  sans rien vérifier. Le service CI **exécute les vérifications** sur chaque nouvelle
  version, dans une machine propre, sans rien conserver d'autre que les résultats.
- **Preuve d'exécution :** le badge CI en haut de ce README affiche l'état de la
  dernière exécution sur `main`. L'historique complet est dans l'onglet
  [Actions](https://github.com/adam446/portail-demandes-service/actions/workflows/ci.yml).
  Exemple d'exécution réussie (les 5 étapes au vert) :
  https://github.com/adam446/portail-demandes-service/actions/runs/46160491537
- **Déploiement proposé (facultatif) :** après une CI verte sur `main`, une étape
  construirait une image Docker et la déploierait sur un environnement de test.
  Elle n'est pas faite dans ce TP.
