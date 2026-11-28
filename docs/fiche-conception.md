# Fiche de conception : portail de demandes de service

_Auteur : Adam Bouatay · Date : 2026-11-28 · Version 1.0_

## 1. Contexte et utilisateurs

Les employés envoient aujourd'hui leurs demandes par courriel : problème informatique,
accès, matériel, incident ou question. Personne ne sait qui traite quoi, ni où en est
une demande. Le module `service-requests` centralise ces demandes, suit leur état et
protège les règles de traitement.

| Utilisateur     | Besoin                                      | Ce qu'il peut faire                                                                                   |
| --------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Employé**     | Signaler un besoin et suivre sa demande     | Créer, consulter et lister **ses** demandes. Ne voit pas les notes internes.                          |
| **Agent**       | Traiter les demandes qui lui sont affectées | Voir toutes les demandes, faire avancer **celles qui lui sont affectées**, ajouter des notes internes |
| **Superviseur** | Répartir le travail et clore les dossiers   | Tout ce que fait l'agent, plus affecter et **fermer**                                                 |

## 2. Cas d'utilisation

| #   | Cas d'utilisation                      | Classe (`src/application/use-cases`)      | Acteurs                      |
| --- | -------------------------------------- | ----------------------------------------- | ---------------------------- |
| 1   | Créer une demande                      | `CreateRequest`                           | Tous                         |
| 2   | Consulter par identifiant              | `GetRequest`                              | Tous (employé : les siennes) |
| 3   | Lister selon un filtre                 | `ListRequests`                            | Tous (employé : les siennes) |
| 4   | Affecter à un agent                    | `AssignRequest`                           | Superviseur                  |
| 5   | Changer l'état                         | `ChangeStatus`                            | Agent affecté, superviseur   |
| 6   | Ajouter une note interne               | `AddInternalNote`                         | Agent, superviseur           |
| 7   | Refuser une action non autorisée       | `authorization.ts`, appelé par chaque cas | – (403)                      |
| 8   | Répondre à une dépendance indisponible | `DependencyUnavailableError` → 503        | – (503)                      |

## 3. Invariants métier

| Invariant                                                     | Où il est protégé                                                            | Test                                     |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------- |
| Le titre et la description ne peuvent pas être vides          | Domaine, `createServiceRequest`                                              | « refuse un champ title vide »           |
| Une demande `CLOSED` ne peut plus être modifiée               | Domaine, `ensureNotClosed` (pour tous les rôles, donc aussi pour les agents) | « Demande fermée »                       |
| Seul un superviseur peut fermer                               | Application, `canChangeStatus`                                               | « un agent ne peut pas fermer »          |
| Affectée avant `IN_PROGRESS`                                  | Domaine, `changeServiceRequestStatus`                                        | « refuse IN_PROGRESS si … pas affectée » |
| `RESOLVED` avant `CLOSED`                                     | Domaine, `changeServiceRequestStatus`                                        | « refuse de fermer une demande %s »      |
| Notes internes visibles seulement par les agents autorisés    | Application, `toRequestView` + `canViewInternalNotes`                        | « notes internes retirées … employé »    |
| Une commande reçue deux fois ne crée qu'un seul changement    | Application, `runIdempotent` dans la transaction                             | « Répétition de la même commande »       |
| Une demande appartient à un propriétaire de données identifié | Domaine, champ `dataOwner = 'service-requests'` + `requesterId` obligatoire  | « création valide … »                    |

Machine d'états retenue : `NEW → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`, plus la
réouverture `RESOLVED → IN_PROGRESS`. `CLOSED` est un état final. Le passage
`NEW → ASSIGNED` se fait uniquement par l'affectation, parce qu'il faut un agent.

## 4. Propriétaire des données

Le module **`service-requests`** est propriétaire des demandes, de leurs notes internes
et des clés d'idempotence. Il est le seul à définir ces données, à les modifier et à
appliquer leurs règles. Ses tables (`requests`, `idempotency`) sont **privées**. Un
autre module (ex. un futur tableau de bord) doit passer par le contrat public (API
REST) ou par un modèle de lecture approuvé. Il ne lit ni n'écrit jamais ces tables
directement. Les **utilisateurs et rôles** appartiennent à l'annuaire de l'organisation.
Le module ne fait que les consulter, par le port `ActorDirectory`.

## 5. Diagramme de frontières

Voir [`diagramme.md`](diagramme.md). On y voit le propriétaire, le contrat public,
l'adaptateur de persistance, le point d'autorisation, la frontière de transaction et
le comportement en cas d'échec.

```
 Interface React ──▶ CONTRAT REST ──▶ Adaptateur HTTP ──▶ Cas d'utilisation ──▶ Domaine
   (web/)            (/api/...)       (validation forme,   (AUTORISATION,        (états,
                                       erreurs → HTTP)      idempotence)          invariants)
                                                                 │
                                                                 ▼ ports
                                          ┌── FRONTIÈRE DE TRANSACTION (UnitOfWork) ──┐
                                          │  Adaptateur persistance → tables privées   │
                                          └────────────────────────────────────────────┘
              Dépendances : toutes les flèches d'import pointent vers le coeur.
```

## 6. Ports et adaptateurs

| Port (`src/application/ports.ts`) | Rôle                                        | Adaptateur actuel                             | Adaptateur futur possible     |
| --------------------------------- | ------------------------------------------- | --------------------------------------------- | ----------------------------- |
| `RequestRepository` (sortie)      | `get`, `save`, `list` des demandes          | `InMemoryRequestRepository`                   | PostgreSQL / SQLite           |
| `IdempotencyStore` (sortie)       | Mémoriser les réponses des commandes        | `InMemoryIdempotencyStore`                    | Table SQL, Redis              |
| `UnitOfWork` (sortie)             | Frontière de transaction                    | `InMemoryUnitOfWork` (copie + commit)         | `BEGIN / COMMIT / ROLLBACK`   |
| `ActorDirectory` (sortie)         | Identité et rôle                            | `InMemoryActorDirectory`                      | Fournisseur d'identité (OIDC) |
| `Clock`, `IdGenerator` (sortie)   | Heure et identifiants (tests déterministes) | `SystemClock`, `SequentialIdGenerator`        | –                             |
| Cas d'utilisation (entrée)        | Opérations exposées                         | Adaptateur HTTP Express (`src/adapters/http`) | CLI, file de messages         |

La composition se fait dans `src/composition.ts`, le seul fichier qui connaît à la fois
le coeur et les adaptateurs. ESLint (`no-restricted-imports`) et un test d'architecture
vérifient que le domaine et les cas d'utilisation n'importent ni Express, ni React, ni
zod, ni client SQL, ni adaptateur.

## 7. Contrats

Voir [`contrats.md`](contrats.md) : **créer une demande** et **changer l'état**. Pour
chacune, on y trouve les champs, les réponses, les erreurs de validation et
d'autorisation, le cas de la ressource inexistante, la répétition et des exemples JSON.

## 8. Stratégie d'autorisation

- **Où :** côté serveur, dans `src/application/authorization.ts`, un seul fichier de
  règles appelé par chaque cas d'utilisation **avant** toute modification.
- **Quoi :** le **rôle** (ex. seul un superviseur affecte ou ferme), et la **ressource**
  quand c'est nécessaire (un agent ne change l'état que des demandes qui lui sont
  affectées, un employé ne voit que ses demandes).
- **Lecture :** les notes internes sont retirées de la réponse (`internalNotes: null`)
  pour un employé, côté serveur. Un appel direct à l'API ne les révèle donc pas.
- **Interface :** elle cache les boutons interdits par confort, sans que ce soit une
  protection. Une case « Afficher toutes les actions » permet de montrer en démo que le
  serveur refuse (403).
- **Identité :** simulée par l'en-tête `X-Actor-Id`. Le rôle est retrouvé dans
  l'annuaire côté serveur et n'est jamais fourni par le client (voir risque R1).

## 9. Reprise et gestion des doublons

**Doublons :** clé d'idempotence obligatoire sur chaque commande. La réponse est
mémorisée dans la même transaction que le changement. La même commande renvoie la même
réponse, et la même clé avec une autre commande donne un 409. Détails dans
[l'ADR 0001](adr/0001-idempotence.md).

**Dépendance indisponible :**

1. L'adaptateur de persistance lève `DependencyUnavailableError`. C'est le contrat de
   tous les ports.
2. `UnitOfWork` annule la transaction, donc pas d'écriture partielle. La clé n'est pas
   mémorisée.
3. L'adaptateur HTTP répond `503` avec `Retry-After: 5`, et le message précise
   qu'aucune modification n'a été appliquée.
4. L'interface affiche « Service indisponible » et un bouton **Réessayer** qui renvoie
   la commande avec **la même clé**.

**Choix retenu :** réponse d'erreur et reprise manuelle par l'utilisateur.
**Limites :** pas de nouvelle tentative automatique côté serveur ni de file d'attente.
Si le stockage reste en panne, la demande n'est pas enregistrée et l'utilisateur doit
réessayer plus tard. Une file d'attente (ex. boîte d'envoi) serait l'étape suivante si
la disponibilité devenait critique.

**Opération partielle :** testée avec le mode de panne `idempotency-write` (la demande
est écrite, puis la clé échoue). La transaction annule la demande, et la reprise avec
la même clé ne crée qu'une seule demande.

## 10. Risques architecturaux à faire approuver

| #   | Risque / décision                                                                     | Impact                                                 | Proposition                                                                                                |
| --- | ------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| R1  | **Identité simulée** (`X-Actor-Id` sans authentification)                             | N'importe qui peut se faire passer pour un superviseur | Acceptable pour le TP. En production, un jeton OIDC/JWT validé par un adaptateur, sans changement du coeur |
| R2  | **Base en mémoire**                                                                   | Données perdues au redémarrage                         | Acceptable pour le TP. Les ports permettent de passer à PostgreSQL (voir ADR 0001, migration)              |
| R3  | **Transactions sérialisées** (une à la fois)                                          | Débit limité                                           | Suffisant pour le TP. En SQL, contrainte d'unicité et verrou par ligne                                     |
| R4  | **Clés d'idempotence conservées indéfiniment**                                        | Croissance du stockage                                 | Ajouter une expiration (24 h) avant la production                                                          |
| R5  | **`CLOSED` verrouillé pour tous**, superviseur compris (la règle ne vise que l'agent) | Une erreur de fermeture ne peut pas être corrigée      | Plus strict que l'énoncé. À confirmer, sinon ajouter une réouverture réservée au superviseur               |
| R6  | **Réouverture `RESOLVED → IN_PROGRESS`** ajoutée                                      | Une transition de plus que le minimum                  | Correspond à un besoin réel (solution qui ne fonctionne pas). À approuver                                  |
| R7  | **Pas de reprise automatique** en cas de panne                                        | L'utilisateur doit cliquer sur Réessayer               | Suffisant pour le TP. File d'attente possible plus tard                                                    |
