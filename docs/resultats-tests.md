# Résultats des tests

Exécution : 2026-11-28 · commit `ead5f9b` · commande `npm test` (Vitest)

**77 / 77 tests réussis, 0 échec**, répartis dans 5 fichiers.

Les mêmes tests sont relancés automatiquement par la CI à chaque push (voir le README, section « Pipeline CI »).

| Fichier                                   | Couvre                                                | Réussis |
| ----------------------------------------- | ----------------------------------------------------- | ------- |
| `tests/domain/service-request.test.ts`    | Domaine (règles métier, machine d’états)              | 20 / 20 |
| `tests/application/use-cases.test.ts`     | Cas d’utilisation (autorisation, idempotence, pannes) | 23 / 23 |
| `tests/adapters/http.test.ts`             | Adaptateur HTTP (contrat REST)                        | 13 / 13 |
| `tests/ui/app.test.tsx`                   | Interface (affichage des erreurs)                     | 6 / 6   |
| `tests/architecture/dependencies.test.ts` | Architecture (règle de dépendance)                    | 15 / 15 |

## Domaine (règles métier, machine d’états)

`tests/domain/service-request.test.ts`

**Création d’une demande**

- ✅ crée une demande valide à l’état NEW, avec un propriétaire de données identifié
- ✅ refuse un champ title vide
- ✅ refuse un champ title vide
- ✅ refuse un champ description vide
- ✅ refuse un champ description vide
- ✅ refuse un titre trop long

**Machine d’états**

- ✅ suit le parcours complet NEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED
- ✅ refuse IN_PROGRESS si la demande n’est pas affectée
- ✅ refuse de fermer une demande NEW (doit être RESOLVED)
- ✅ refuse de fermer une demande ASSIGNED (doit être RESOLVED)
- ✅ refuse de fermer une demande IN_PROGRESS (doit être RESOLVED)
- ✅ refuse de sauter une étape (ASSIGNED → RESOLVED)
- ✅ permet de rouvrir une demande résolue (RESOLVED → IN_PROGRESS)
- ✅ affecter une demande NEW la fait passer à ASSIGNED
- ✅ réaffecter une demande en cours garde l’état IN_PROGRESS

**Demande fermée**

- ✅ ne peut plus changer d’état
- ✅ ne peut plus être réaffectée
- ✅ ne peut plus recevoir de note

**Notes internes**

- ✅ ajoute une note sans modifier la demande d’origine
- ✅ refuse une note vide

## Cas d’utilisation (autorisation, idempotence, pannes)

`tests/application/use-cases.test.ts`

**Créer une demande**

- ✅ création valide : la demande est NEW et appartient à son demandeur
- ✅ création invalide : un titre vide est refusé et rien n’est enregistré

**Répétition de la même commande (idempotence)**

- ✅ la même création reçue deux fois ne crée qu’une demande et rejoue la réponse
- ✅ deux envois simultanés de la même commande ne créent qu’un changement
- ✅ un changement d’état répété est appliqué une seule fois
- ✅ la même clé réutilisée pour une autre commande est refusée
- ✅ une commande refusée n’est pas mémorisée : on peut la corriger avec la même clé

**Consulter une demande**

- ✅ lecture d’une demande inexistante : NotFoundError
- ✅ un employé ne peut pas consulter la demande d’un autre employé
- ✅ un employé ne voit que ses propres demandes dans la liste
- ✅ filtre la liste par état

**Autorisation côté serveur**

- ✅ fermeture par un utilisateur non autorisé : un agent ne peut pas fermer
- ✅ un superviseur peut fermer une demande résolue
- ✅ un agent non affecté ne peut pas changer l’état
- ✅ un employé ne peut pas affecter une demande
- ✅ on ne peut affecter qu’à un agent connu
- ✅ un employé ne peut pas ajouter de note interne
- ✅ les notes internes sont retirées de la réponse pour un employé
- ✅ un utilisateur inconnu n’est pas authentifié

**Transitions interdites**

- ✅ même un superviseur ne peut pas fermer une demande IN_PROGRESS
- ✅ une demande fermée ne peut plus être modifiée par un agent

**Échec de l’adaptateur de persistance**

- ✅ stockage indisponible : DependencyUnavailableError et aucune donnée créée
- ✅ échec à mi-chemin : la transaction annule la demande déjà écrite

## Adaptateur HTTP (contrat REST)

`tests/adapters/http.test.ts`

**Contrat HTTP — POST /api/requests**

- ✅ 201 et la demande créée
- ✅ 400 VALIDATION_ERROR pour un titre vide (règle métier)
- ✅ 400 INVALID_INPUT pour une catégorie inconnue (validation d’interface)
- ✅ 400 sans clé d’idempotence
- ✅ 401 pour un utilisateur inconnu
- ✅ même commande reçue deux fois : même réponse, une seule demande
- ✅ 409 si la clé est réutilisée pour une autre commande

**Contrat HTTP — GET /api/requests/:id**

- ✅ 404 pour une demande inexistante
- ✅ 403 si un employé consulte la demande d’un autre

**Contrat HTTP — POST /api/requests/:id/status**

- ✅ 403 si un agent tente de fermer, même en contournant l’interface
- ✅ 200 quand le superviseur ferme une demande résolue
- ✅ 409 INVALID_TRANSITION pour une transition interdite

**Dépendance indisponible**

- ✅ 503 + Retry-After quand la persistance ne répond pas, puis reprise normale

## Interface (affichage des erreurs)

`tests/ui/app.test.tsx`

**Interface : affichage des erreurs**

- ✅ affiche « Service indisponible » quand la liste ne peut pas être chargée, puis réessaie
- ✅ affiche l’état de chargement pendant la requête
- ✅ affiche le message de validation du serveur pour une création invalide
- ✅ affiche « Accès refusé » quand le serveur refuse une action (403)
- ✅ cache le bouton « Fermée » à un agent (confort seulement, le serveur protège)
- ✅ « Réessayer » renvoie la commande avec la même clé d’idempotence

## Architecture (règle de dépendance)

`tests/architecture/dependencies.test.ts`

**Règle de dépendance**

- ✅ src/domain/actor.ts : n’importe ni technique, ni application, ni adaptateur
- ✅ src/domain/errors.ts : n’importe ni technique, ni application, ni adaptateur
- ✅ src/domain/service-request.ts : n’importe ni technique, ni application, ni adaptateur
- ✅ src/application/authorization.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/errors.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/idempotency.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/ports.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/use-cases/add-internal-note.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/use-cases/assign-request.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/use-cases/change-status.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/use-cases/create-request.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/use-cases/get-request.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/use-cases/list-requests.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/use-cases/resolve-actor.ts : n’importe ni technique, ni adaptateur
- ✅ src/application/views.ts : n’importe ni technique, ni adaptateur
