# Contrat d'intégration n° CI-0001

**Module « service-requests » : API de gestion des demandes de service**

| Champ                     | Valeur                                               |
| ------------------------- | ---------------------------------------------------- |
| Version du contrat        | 1.1                                                  |
| Date                      | 2026-11-28                                           |
| Statut                    | **Proposé** (en attente d'approbation)               |
| Rédacteur                 | _Adam Bouatay_                                       |
| Responsable d'approbation | Architecte principal de l'organisation (rôle fictif) |

> Ce document est un **contrat technique** rédigé dans la forme d'un contrat juridique. Il
> n'a aucune valeur légale : il fixe les engagements entre deux composants logiciels.

---

## Entre les parties

**Le Fournisseur :** le module `service-requests`, seul propriétaire des données des demandes
de service. Il est implémenté dans `src/` et représenté par son rédacteur.

**Le Consommateur :** l'interface Web (`web/`) et tout autre client autorisé à appeler l'API
publique du Fournisseur.

Ensemble, ils sont désignés comme « les Parties ».

## Préambule

**Attendu que** le Fournisseur détient seul les données des demandes de service et en protège
les règles métier;

**attendu que** le Consommateur a besoin de créer, consulter et faire évoluer ces demandes
sans connaître l'implémentation privée du Fournisseur;

**attendu que** les deux Parties doivent pouvoir évoluer séparément sans se briser l'une
l'autre;

**les Parties conviennent de ce qui suit.**

---

## Article 1 : Définitions

Dans le présent contrat, on entend par :

1. **Demande** : une demande de service (problème informatique, accès, matériel, incident ou
   question), identifiée par un identifiant de la forme `REQ-1001`.
2. **Commande** : une requête qui modifie l'état du système (méthode `POST`).
3. **Lecture** : une requête qui ne modifie rien (méthode `GET`).
4. **Acteur** : l'utilisateur au nom duquel la requête est faite (Employé, Agent ou
   Superviseur).
5. **Clé d'idempotence** : un identifiant unique choisi par le Consommateur pour une commande
   donnée, qui permet de la répéter sans effet supplémentaire.
6. **Répétition** : l'envoi d'une même commande plus d'une fois, avec la même clé
   d'idempotence et le même contenu.

## Article 2 : Objet

Le présent contrat définit les entrées, les sorties, les erreurs et le comportement attendu
des opérations publiques du Fournisseur. Il ne révèle rien du stockage ni de la structure
interne du Fournisseur.

## Article 3 : Conditions générales d'accès

3.1. **Adresse de base.** Toutes les opérations sont accessibles sous le préfixe `/api`.

3.2. **Identification.** Chaque requête porte l'en-tête `X-Actor-Id`. Il est simulé et tient
lieu de jeton d'authentification. Le rôle de l'Acteur est toujours déterminé par le
Fournisseur à partir de son annuaire, jamais par le Consommateur.

3.3. **Clé d'idempotence.** Toute commande porte l'en-tête `Idempotency-Key`, de 1 à 200
caractères. Il est **obligatoire**.

3.4. **Indicateur de reprise.** Chaque réponse à une commande porte l'en-tête
`Idempotent-Replayed` : `true` si la commande avait déjà été appliquée, `false` sinon.

3.5. **Format des erreurs.** Toute erreur est renvoyée sous la forme suivante :

```json
{ "error": { "code": "…", "message": "…", "details": "…" } }
```

Le champ `details` est facultatif.

## Article 4 : Engagements du Fournisseur

Le Fournisseur s'engage à :

1. **vérifier** lui-même, côté serveur, la forme des données, les droits de l'Acteur et les
   règles métier, quelle que soit l'interface utilisée;
2. **appliquer chaque commande en entier ou pas du tout** : en cas d'échec, aucune
   modification partielle n'est conservée;
3. **ne jamais appliquer deux fois** une commande répétée (article 11);
4. **ne jamais exposer** les notes internes à un Employé : le champ `internalNotes` lui est
   alors renvoyé à `null`;
5. **ignorer** les champs inconnus reçus dans le corps d'une requête, sans erreur;
6. **signaler toute erreur** par un code HTTP et un `error.code` conformes à l'article 9.

## Article 5 : Engagements du Consommateur

Le Consommateur s'engage à :

1. **générer une nouvelle clé d'idempotence** pour chaque nouvelle intention de l'utilisateur;
2. **réutiliser la même clé** lorsqu'il répète une commande après une erreur réseau ou une
   réponse `503`;
3. **respecter** l'en-tête `Retry-After` avant de réessayer;
4. **ignorer** les champs inconnus présents dans les réponses, afin de rester compatible avec
   les versions futures;
5. **ne pas considérer** le masquage d'un bouton dans l'interface comme une mesure de
   sécurité : seul le Fournisseur fait foi.

---

## Article 6 : Opération 1 : créer une demande

6.1. **Commande.** `POST /api/requests`

6.2. **Champs obligatoires.**

| Champ                     | Type   | Règle d'interface (HTTP)                               | Règle métier (domaine)        |
| ------------------------- | ------ | ------------------------------------------------------ | ----------------------------- |
| `title`                   | chaîne | présent, de type chaîne                                | non vide après `trim`, ≤ 200  |
| `description`             | chaîne | présent, de type chaîne                                | non vide après `trim`, ≤ 5000 |
| `category`                | enum   | `IT_PROBLEM` `ACCESS` `HARDWARE` `INCIDENT` `QUESTION` |                               |
| en-tête `X-Actor-Id`      | chaîne | Acteur connu                                           | devient `requesterId`         |
| en-tête `Idempotency-Key` | chaîne | 1 à 200 caractères                                     |                               |

6.3. **Exemple de requête.**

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

6.4. **Réponses possibles.**

| Cas                                 | Réponse                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| Succès                              | `201`, la demande créée, `Idempotent-Replayed: false`                                           |
| Répétition (même clé, même contenu) | `201`, **la même réponse** (même `id`), `Idempotent-Replayed: true`, aucune nouvelle demande    |
| Même clé, contenu différent         | `409 IDEMPOTENCY_KEY_REUSED`                                                                    |
| Titre ou description vide           | `400 VALIDATION_ERROR` (`details.field` = `title` ou `description`)                             |
| Catégorie inconnue, champ manquant  | `400 INVALID_INPUT`                                                                             |
| Clé absente                         | `400 IDEMPOTENCY_KEY_REQUIRED`                                                                  |
| Acteur inconnu                      | `401 UNAUTHENTICATED`                                                                           |
| Erreur d'autorisation               | Sans objet : tout Acteur connu peut créer une demande (seul le `401` s'applique)                |
| Ressource inexistante               | Sans objet (création)                                                                           |
| Stockage indisponible               | `503 DEPENDENCY_UNAVAILABLE` : rien n'est créé, le Consommateur peut réessayer avec la même clé |

6.5. **Exemple de réponse (201).**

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

Le champ `internalNotes` vaut `null` pour un Employé (article 4.4). Pour un Agent ou un
Superviseur, c'est un tableau.

---

## Article 7 : Opération 2 : changer l'état d'une demande

7.1. **Commande.** `POST /api/requests/{id}/status`

7.2. **Champs obligatoires.**

| Champ                     | Type   | Règle                                              |
| ------------------------- | ------ | -------------------------------------------------- |
| `{id}` (chemin)           | chaîne | identifiant de la demande                          |
| `newStatus`               | enum   | `NEW` `ASSIGNED` `IN_PROGRESS` `RESOLVED` `CLOSED` |
| en-tête `X-Actor-Id`      | chaîne | Acteur connu                                       |
| en-tête `Idempotency-Key` | chaîne | 1 à 200 caractères                                 |

7.3. **Correspondance avec l'exemple de commande de l'énoncé.** La commande suivante :

```json
{
  "request_id": "REQ-1042",
  "actor_id": "agent-17",
  "new_status": "IN_PROGRESS",
  "idempotency_key": "change-REQ-1042-03"
}
```

s'exprime ainsi dans le présent contrat :

```http
POST /api/requests/REQ-1042/status
X-Actor-Id: agent-17
Idempotency-Key: change-REQ-1042-03
Content-Type: application/json

{ "newStatus": "IN_PROGRESS" }
```

L'identité et la clé passent en en-têtes, car ce sont des métadonnées de transport et non des
données métier. La demande visée figure dans le chemin.

7.4. **Transitions permises.**

```
NEW ──(affectation)──▶ ASSIGNED ──▶ IN_PROGRESS ──▶ RESOLVED ──▶ CLOSED
                                        ▲               │
                                        └── réouverture ┘
```

L'état `CLOSED` est définitif.

7.5. **Autorisations.**

| Transition      | Superviseur | Agent affecté | Autre agent | Employé |
| --------------- | :---------: | :-----------: | :---------: | :-----: |
| → `IN_PROGRESS` |     ✅      |      ✅       |     ❌      |   ❌    |
| → `RESOLVED`    |     ✅      |      ✅       |     ❌      |   ❌    |
| → `CLOSED`      |     ✅      |      ❌       |     ❌      |   ❌    |

7.6. **Réponses possibles.**

| Cas                                            | Réponse                                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------------------- |
| Succès                                         | `200`, la demande à jour, `Idempotent-Replayed: false`                        |
| Répétition (même clé, même contenu)            | `200`, la même réponse, `Idempotent-Replayed: true`, pas de second changement |
| Même clé, autre `newStatus` ou autre demande   | `409 IDEMPOTENCY_KEY_REUSED`                                                  |
| `newStatus` absent ou hors liste               | `400 INVALID_INPUT`                                                           |
| La demande n'existe pas                        | `404 NOT_FOUND`                                                               |
| Un Agent tente de fermer                       | `403 FORBIDDEN` (« Seul un superviseur peut fermer une demande. »)            |
| Agent non affecté, ou Employé                  | `403 FORBIDDEN`                                                               |
| `IN_PROGRESS` sans agent affecté               | `409 INVALID_TRANSITION`                                                      |
| `CLOSED` alors que l'état n'est pas `RESOLVED` | `409 INVALID_TRANSITION`                                                      |
| Demande déjà `CLOSED`                          | `409 REQUEST_CLOSED`                                                          |
| Stockage indisponible                          | `503 DEPENDENCY_UNAVAILABLE`, aucun changement appliqué                       |

7.7. **Exemple d'erreur (403).**

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Seul un superviseur peut fermer une demande."
  }
}
```

---

## Article 8 : Autres opérations

Les opérations suivantes sont soumises aux mêmes conditions générales (articles 3 à 5) et au
même barème des erreurs (article 9).

| Opération                | Requête                                           | Corps                       | Succès | Droits                                                  |
| ------------------------ | ------------------------------------------------- | --------------------------- | ------ | ------------------------------------------------------- |
| Consulter                | `GET /api/requests/{id}`                          | –                           | 200    | Employé : ses demandes seulement (sinon `403`)          |
| Lister                   | `GET /api/requests?status=&category=&assigneeId=` | –                           | 200    | Employé : filtré sur ses demandes                       |
| Affecter                 | `POST /api/requests/{id}/assignment`              | `{ "agentId": "agent-17" }` | 200    | Superviseur; `agentId` doit être un agent (sinon `400`) |
| Ajouter une note interne | `POST /api/requests/{id}/notes`                   | `{ "body": "…" }`           | 201    | Agent ou Superviseur                                    |

## Article 9 : Barème des erreurs

| Code HTTP | `error.code`                           | Signification                                                          |
| --------- | -------------------------------------- | ---------------------------------------------------------------------- |
| 400       | `INVALID_INPUT`, `INVALID_JSON`        | Validation d'interface : forme ou type invalide                        |
| 400       | `VALIDATION_ERROR`                     | Règle métier violée (ex. titre vide); `details.field` indique le champ |
| 400       | `IDEMPOTENCY_KEY_REQUIRED`             | En-tête `Idempotency-Key` absent                                       |
| 401       | `UNAUTHENTICATED`                      | Acteur absent ou inconnu                                               |
| 403       | `FORBIDDEN`                            | Acteur connu, mais sans le droit de faire cette opération              |
| 404       | `NOT_FOUND`                            | La demande n'existe pas                                                |
| 409       | `INVALID_TRANSITION`, `REQUEST_CLOSED` | La machine d'états refuse l'opération                                  |
| 409       | `IDEMPOTENCY_KEY_REUSED`               | Même clé déjà utilisée pour une commande différente                    |
| 503       | `DEPENDENCY_UNAVAILABLE`               | Stockage indisponible, rien n'a été appliqué (en-tête `Retry-After`)   |

## Article 10 : Ordre de priorité des vérifications

Lorsque plusieurs erreurs s'appliquent à une même requête, le Fournisseur renvoie la
première, dans l'ordre suivant :

identité (`401`) → forme (`400`) → clé absente (`400`) → clé connue (rejeu ou `409`) →
existence (`404`) → autorisation (`403`) → règle métier (`409`).

## Article 11 : Répétition et reprise

11.1. Lorsqu'une commande est **répétée** (même clé, même Acteur, même contenu), le Fournisseur
renvoie la réponse d'origine, sans appliquer la commande une seconde fois, avec l'en-tête
`Idempotent-Replayed: true`.

11.2. Lorsqu'une clé déjà utilisée accompagne une commande **différente**, le Fournisseur la
refuse avec `409 IDEMPOTENCY_KEY_REUSED`.

11.3. Une commande **refusée** (`400`, `403`, `404`, `409`) ou **interrompue** (`503`) n'est pas
mémorisée. Le Consommateur peut la renvoyer avec la même clé une fois la cause corrigée.

11.4. Le détail de cette décision figure dans l'ADR 0001
([`adr/0001-idempotence.md`](adr/0001-idempotence.md)).

## Article 12 : Indisponibilité

12.1. Si le stockage du Fournisseur est indisponible, celui-ci répond
`503 DEPENDENCY_UNAVAILABLE` avec l'en-tête `Retry-After: 5`.

12.2. Dans ce cas, le Fournisseur garantit qu'**aucune modification n'a été appliquée**.

12.3. Le Consommateur affiche « Service indisponible » et propose de réessayer avec la même clé
(article 5.2).

## Article 13 : Évolution du contrat

13.1. **Changements compatibles.** L'ajout d'un champ facultatif, d'une opération ou d'un
`error.code` constitue un changement compatible. Il donne lieu à une version mineure (ex.
1.1 → 1.2), sans action requise du Consommateur (article 5.4).

13.2. **Changements incompatibles.** La suppression ou le renommage d'un champ, l'ajout d'un
champ obligatoire ou la modification du sens d'un code d'erreur constituent un changement
incompatible. Il donne lieu à une version majeure (ex. 1.x → 2.0), approuvée par le
responsable d'approbation et documentée dans un ADR.

13.3. Toute modification du présent contrat est accompagnée de la mise à jour des tests
correspondants.

## Article 14 : Confidentialité

14.1. Le stockage du Fournisseur est privé : aucun autre module n'y accède directement. Le
présent contrat est la seule voie d'accès aux données.

14.2. Les notes internes sont réservées aux Agents et aux Superviseurs (article 4.4).

## Article 15 : Preuve de conformité

En cas de désaccord sur le comportement attendu, les tests automatisés font foi :

- `tests/adapters/http.test.ts` : codes HTTP, en-têtes et format des réponses;
- `tests/application/use-cases.test.ts` : autorisations, idempotence et transactions.

Ces tests sont exécutés à chaque modification par le pipeline d'intégration continue
(`.github/workflows/ci.yml`).

## Article 16 : Entrée en vigueur

Le présent contrat entre en vigueur à la date de son approbation par le responsable
d'approbation. Jusqu'à cette date, il conserve le statut **Proposé**.

---

## Signatures

| Rôle                      | Nom                                                  | Date | Signature |
| ------------------------- | ---------------------------------------------------- | ---- | --------- |
| Rédacteur (Fournisseur)   | Adam Bouatay                                         |      |           |
| Responsable d'approbation | Architecte principal de l'organisation (rôle fictif) |      |           |
