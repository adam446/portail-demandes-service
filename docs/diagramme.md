# Diagramme de frontières

GitHub affiche directement le diagramme (Mermaid). Les flèches pleines indiquent
le sens des **appels**. Les flèches pointillées indiquent le sens des **dépendances**
(qui importe qui) : elles pointent toutes vers le coeur.

```mermaid
flowchart TB
  subgraph UI["Transport / UI — web/ (React)"]
    UIc["Composants React<br/>états : chargement · erreur · accès refusé<br/>« Réessayer » = même clé d'idempotence"]
    APIc["ApiClient (web/src/api.ts)"]
  end

  CONTRACT{{"CONTRAT PUBLIC — API REST /api/requests<br/>docs/contrats.md"}}

  subgraph HTTP["Adaptateur HTTP — src/adapters/http (Express)"]
    H1["Validation d'interface (zod)<br/>forme et types seulement"]
    H2["Traduction des erreurs → 400/401/403/404/409/503"]
  end

  subgraph OWNER["Module propriétaire des données : service-requests"]
    subgraph APP["Cas d'utilisation — src/application"]
      AUTH["AUTORISATION<br/>authorization.ts<br/>rôle + ressource, avant toute écriture"]
      UC["CreateRequest · GetRequest · ListRequests<br/>AssignRequest · ChangeStatus · AddInternalNote"]
      IDEM["Idempotence<br/>rejouer ou refuser (409)"]
    end
    subgraph DOM["Domaine — src/domain"]
      SR["ServiceRequest<br/>machine d'états + invariants"]
    end
    subgraph PORTS["Ports — src/application/ports.ts"]
      P1["RequestRepository"]
      P2["IdempotencyStore"]
      P3["UnitOfWork"]
      P4["ActorDirectory · Clock · IdGenerator"]
    end
  end

  subgraph TX["FRONTIÈRE DE TRANSACTION — UnitOfWork.run()"]
    PERS["Adaptateur de persistance<br/>src/adapters/persistence/in-memory<br/>(remplaçable par SQLite / PostgreSQL)"]
    TABLES[("Tables privées<br/>requests · idempotency")]
  end

  DIR["Adaptateur d'identité<br/>InMemoryActorDirectory"]
  COMP["Composition — src/composition.ts<br/>seul endroit qui relie coeur et adaptateurs"]

  UIc --> APIc --> CONTRACT --> H1 --> UC
  UC --> AUTH
  UC --> IDEM
  UC --> SR
  UC --> P1 & P2 & P3 & P4
  P3 -. implémenté par .-> PERS
  P1 -. implémenté par .-> PERS
  P2 -. implémenté par .-> PERS
  P4 -. implémenté par .-> DIR
  PERS --> TABLES
  COMP -. assemble .-> HTTP
  COMP -. assemble .-> APP
  COMP -. assemble .-> PERS

  FAIL["EN CAS D'ÉCHEC<br/>1. l'adaptateur lève DependencyUnavailableError<br/>2. UnitOfWork annule tout (rollback), la clé n'est pas mémorisée<br/>3. l'adaptateur HTTP répond 503 + Retry-After<br/>4. l'interface affiche « Service indisponible » + Réessayer (même clé)"]
  PERS -. panne .-> FAIL
  FAIL -.-> H2
```

## Comment lire le diagramme

| Élément demandé               | Où il se trouve                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| Propriétaire des demandes     | Module `service-requests` (cadre « OWNER »), constante `DATA_OWNER` dans le domaine            |
| Contrat public de l'interface | API REST `/api/requests…`, décrite dans `docs/contrats.md`                                     |
| Adaptateur de persistance     | `src/adapters/persistence/in-memory/*`, derrière les ports `RequestRepository`, `UnitOfWork`   |
| Où l'autorisation s'applique  | `src/application/authorization.ts`, appelée par chaque cas d'utilisation, côté serveur         |
| Frontière de transaction      | `UnitOfWork.run()` : écriture de la demande + clé d'idempotence, validées ensemble ou annulées |
| Comportement en cas d'échec   | Cadre « EN CAS D'ÉCHEC » : rollback → 503 → message + Réessayer avec la même clé               |

## Parcours d'une commande (ex. fermer une demande)

1. L'interface envoie `POST /api/requests/REQ-1001/status` avec `X-Actor-Id` et `Idempotency-Key`.
2. L'adaptateur HTTP vérifie la **forme** (`newStatus` fait partie des états connus) et retrouve l'acteur.
3. `ChangeStatus` ouvre une transaction et vérifie la clé d'idempotence (rejouer, refuser ou continuer).
4. Il charge la demande. Si elle n'existe pas : `NotFoundError` (404).
5. **Autorisation** : seul un superviseur peut fermer. Sinon : `ForbiddenError` (403).
6. **Domaine** : la demande doit être `RESOLVED`. Sinon : `InvalidTransitionError` (409).
7. Il sauvegarde la demande, mémorise la réponse sous la clé, et la transaction est validée.
8. L'adaptateur HTTP répond 200 avec l'en-tête `Idempotent-Replayed: false`.
