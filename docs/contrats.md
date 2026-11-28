# Contrats d'intégration

Contrat public du module `service-requests`, utilisé par l'interface (ou tout autre
consommateur). Il décrit les entrées, les sorties, les erreurs et le comportement
attendu, sans rien révéler du stockage.

## Conventions communes

| Élément               | Règle                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------- |
| Base                  | `/api`                                                                                    |
| Identité              | En-tête `X-Actor-Id` (simulé, remplace un jeton). Le rôle vient de l'annuaire serveur.    |
| Idempotence           | En-tête `Idempotency-Key` **obligatoire** sur toute commande (`POST`), 1 à 200 caractères |
| Indicateur de reprise | Réponse `Idempotent-Replayed: true` si la commande avait déjà été appliquée               |
| Format d'erreur       | `{ "error": { "code": "…", "message": "…", "details": … } }`                              |

| Code HTTP | `error.code`                           | Signification                                                           |
| --------- | -------------------------------------- | ----------------------------------------------------------------------- |
| 400       | `INVALID_INPUT`, `INVALID_JSON`        | Validation d'interface : forme ou type invalide                         |
| 400       | `VALIDATION_ERROR`                     | Règle métier violée (ex. titre vide) ; `details.field` indique le champ |
| 400       | `IDEMPOTENCY_KEY_REQUIRED`             | En-tête `Idempotency-Key` absent                                        |
| 401       | `UNAUTHENTICATED`                      | Utilisateur absent ou inconnu                                           |
| 403       | `FORBIDDEN`                            | Utilisateur connu, mais sans le droit de faire cette opération          |
| 404       | `NOT_FOUND`                            | La demande n'existe pas                                                 |
| 409       | `INVALID_TRANSITION`, `REQUEST_CLOSED` | La machine d'états refuse l'opération                                   |
| 409       | `IDEMPOTENCY_KEY_REUSED`               | Même clé déjà utilisée pour une commande différente                     |
| 503       | `DEPENDENCY_UNAVAILABLE`               | Stockage indisponible, rien n'a été appliqué (en-tête `Retry-After`)    |

---

## Opération 1 : créer une demande

**Commande :** `POST /api/requests`

**Champs obligatoires**

| Champ                     | Type   | Règle d'interface (HTTP)                               | Règle métier (domaine)        |
| ------------------------- | ------ | ------------------------------------------------------ | ----------------------------- |
| `title`                   | chaîne | présent, de type chaîne                                | non vide après `trim`, ≤ 200  |
| `description`             | chaîne | présent, de type chaîne                                | non vide après `trim`, ≤ 5000 |
| `category`                | enum   | `IT_PROBLEM` `ACCESS` `HARDWARE` `INCIDENT` `QUESTION` |                               |
| en-tête `X-Actor-Id`      | chaîne | utilisateur connu                                      | devient `requesterId`         |
| en-tête `Idempotency-Key` | chaîne | 1 à 200 caractères                                     |                               |

**Exemple de requête**

```http
POST /api/requests
X-Actor-Id: employee-1
Idempotency-Key: create-7f3a2c
Content-Type: application/json

{
  "title": "Écran noir",
  "description": "Mon écran ne s'allume plus depuis ce matin.",
  "category": "HARDWARE"
}
```

**Réponses possibles**

| Cas                                   | Réponse                                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Succès                                | `201`, la demande créée, `Idempotent-Replayed: false`                                                |
| Même clé et même contenu (répétition) | `201`, **la même réponse** (même `id`), `Idempotent-Replayed: true`, aucune nouvelle demande         |
| Même clé, contenu différent           | `409 IDEMPOTENCY_KEY_REUSED`                                                                         |
| Titre ou description vide             | `400 VALIDATION_ERROR` (`details.field` = `title` / `description`)                                   |
| Catégorie inconnue, champ manquant    | `400 INVALID_INPUT`                                                                                  |
| Clé absente                           | `400 IDEMPOTENCY_KEY_REQUIRED`                                                                       |
| Utilisateur inconnu                   | `401 UNAUTHENTICATED`                                                                                |
| Erreur d'autorisation                 | Aucune pour cette opération : tout utilisateur connu peut créer une demande (seul le 401 s'applique) |
| Ressource inexistante                 | Ne s'applique pas (création)                                                                         |
| Stockage indisponible                 | `503 DEPENDENCY_UNAVAILABLE` : rien n'est créé, on peut réessayer avec la même clé                   |

**Exemple de réponse (201)**

```json
{
  "id": "REQ-1004",
  "dataOwner": "service-requests",
  "title": "Écran noir",
  "description": "Mon écran ne s'allume plus depuis ce matin.",
  "category": "HARDWARE",
  "status": "NEW",
  "requesterId": "employee-1",
  "assigneeId": null,
  "internalNotes": null,
  "createdAt": "2026-11-28T15:20:00.000Z",
  "updatedAt": "2026-11-28T15:20:00.000Z"
}
```

`internalNotes` vaut `null` quand l'appelant n'a pas le droit de voir les notes (employé).
Pour un agent ou un superviseur, c'est un tableau.

---

## Opération 2 : changer l'état d'une demande

**Commande :** `POST /api/requests/{id}/status`

**Champs obligatoires**

| Champ                     | Type   | Règle                                              |
| ------------------------- | ------ | -------------------------------------------------- |
| `{id}` (chemin)           | chaîne | identifiant de la demande                          |
| `newStatus`               | enum   | `NEW` `ASSIGNED` `IN_PROGRESS` `RESOLVED` `CLOSED` |
| en-tête `X-Actor-Id`      | chaîne | utilisateur connu                                  |
| en-tête `Idempotency-Key` | chaîne | 1 à 200 caractères                                 |

**Équivalence avec l'exemple de commande de l'énoncé**

```json
{
  "request_id": "REQ-1042",
  "actor_id": "agent-17",
  "new_status": "IN_PROGRESS",
  "idempotency_key": "change-REQ-1042-03"
}
```

devient :

```http
POST /api/requests/REQ-1042/status
X-Actor-Id: agent-17
Idempotency-Key: change-REQ-1042-03
Content-Type: application/json

{ "newStatus": "IN_PROGRESS" }
```

L'identité et la clé passent en en-têtes : ce sont des métadonnées de transport, pas
des données métier. La demande ciblée est dans le chemin.

**Transitions permises (machine d'états)**

```
NEW ──(affectation)──▶ ASSIGNED ──▶ IN_PROGRESS ──▶ RESOLVED ──▶ CLOSED
                                        ▲               │
                                        └── réouverture ┘
```

**Autorisations**

| Transition      | Superviseur | Agent affecté | Autre agent | Employé |
| --------------- | :---------: | :-----------: | :---------: | :-----: |
| → `IN_PROGRESS` |     ✅      |      ✅       |     ❌      |   ❌    |
| → `RESOLVED`    |     ✅      |      ✅       |     ❌      |   ❌    |
| → `CLOSED`      |     ✅      |      ❌       |     ❌      |   ❌    |

**Réponses possibles**

| Cas                                            | Réponse                                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------------------- |
| Succès                                         | `200`, la demande à jour, `Idempotent-Replayed: false`                        |
| Même commande répétée (même clé, même contenu) | `200`, la même réponse, `Idempotent-Replayed: true`, pas de second changement |
| Même clé, autre `newStatus` ou autre demande   | `409 IDEMPOTENCY_KEY_REUSED`                                                  |
| `newStatus` absent ou hors liste               | `400 INVALID_INPUT`                                                           |
| La demande n'existe pas                        | `404 NOT_FOUND`                                                               |
| Un agent tente de fermer                       | `403 FORBIDDEN` (« Seul un superviseur peut fermer une demande. »)            |
| Agent non affecté, ou employé                  | `403 FORBIDDEN`                                                               |
| `IN_PROGRESS` sans agent affecté               | `409 INVALID_TRANSITION`                                                      |
| `CLOSED` alors que l'état n'est pas `RESOLVED` | `409 INVALID_TRANSITION`                                                      |
| Demande déjà `CLOSED`                          | `409 REQUEST_CLOSED`                                                          |
| Stockage indisponible                          | `503 DEPENDENCY_UNAVAILABLE`, aucun changement appliqué                       |

**Ordre des vérifications** (il détermine l'erreur renvoyée quand plusieurs s'appliquent) :
identité (401) → forme (400) → clé absente (400) → clé connue (rejeu ou 409) →
existence (404) → autorisation (403) → règle métier (409).

**Exemple d'erreur (403)**

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Seul un superviseur peut fermer une demande."
  }
}
```

---

## Autres opérations (résumé)

| Opération                | Requête                                           | Corps                       | Succès | Droits                                                 |
| ------------------------ | ------------------------------------------------- | --------------------------- | ------ | ------------------------------------------------------ |
| Consulter                | `GET /api/requests/{id}`                          | –                           | 200    | Employé : ses demandes seulement (sinon 403)           |
| Lister                   | `GET /api/requests?status=&category=&assigneeId=` | –                           | 200    | Employé : filtré sur ses demandes                      |
| Affecter                 | `POST /api/requests/{id}/assignment`              | `{ "agentId": "agent-17" }` | 200    | Superviseur ; `agentId` doit être un agent (sinon 400) |
| Ajouter une note interne | `POST /api/requests/{id}/notes`                   | `{ "body": "…" }`           | 201    | Agent ou superviseur                                   |
