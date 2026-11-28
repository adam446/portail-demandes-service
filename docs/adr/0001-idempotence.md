# ADR 0001 : gestion de l'idempotence des commandes

| Champ                     | Valeur                                                   |
| ------------------------- | -------------------------------------------------------- |
| Statut                    | **Proposé** (en attente d'approbation)                   |
| Date                      | 2026-11-28                                               |
| Auteur                    | _[ton nom]_                                              |
| Responsable d'approbation | _[nom de l'enseignant]_, architecte responsable du cours |

## Contexte

Une règle métier impose qu'**une même commande reçue deux fois ne crée pas deux
changements métier**. Les doublons arrivent pour des raisons ordinaires :

- l'utilisateur clique deux fois sur « Créer » ;
- la réponse se perd sur le réseau (délai dépassé) et le client réessaie, alors que
  le serveur avait déjà appliqué la commande ;
- le stockage tombe en panne pendant la commande et l'utilisateur clique sur « Réessayer ».

Sans protection, une création répétée produit deux demandes. Un changement d'état
répété (`ASSIGNED → IN_PROGRESS` reçu deux fois) produit une erreur 409 trompeuse à
la seconde réception, alors que l'opération a réussi.

Contraintes : le TP utilise une base en mémoire, mais la solution doit rester valable
avec une base SQL. Le domaine ne doit pas en dépendre.

## Décision

1. **Toute commande** (création, affectation, changement d'état, note) exige un en-tête
   `Idempotency-Key`, généré par le client (un UUID par action de l'utilisateur).
2. Le serveur calcule une **empreinte** de la commande : opération, auteur et contenu.
3. Dans **la même transaction** que le changement métier (`UnitOfWork`), le cas
   d'utilisation :
   - **rejoue la réponse mémorisée** si la clé est connue avec la même empreinte
     (même code HTTP, même corps, en-tête `Idempotent-Replayed: true`) ;
   - **refuse avec 409** `IDEMPOTENCY_KEY_REUSED` si la clé est connue avec une autre
     empreinte ;
   - sinon applique le changement, puis mémorise la réponse sous la clé.
4. **Les échecs ne sont pas mémorisés.** Une commande refusée (400, 403, 409) ou
   interrompue (503) peut être réessayée ou corrigée avec la même clé.
5. Le bouton « Réessayer » de l'interface **réutilise la même clé**.
6. Les transactions s'exécutent une à la fois. Deux envois simultanés de la même
   commande ne peuvent donc pas s'appliquer tous les deux.

La logique se trouve dans `src/application/idempotency.ts` (coeur), derrière le port
`IdempotencyStore`. Le domaine n'en sait rien.

## Alternatives considérées

| Option                                                                                                                  | Pourquoi elle n'est pas retenue                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Ne rien faire, désactiver le bouton côté interface**                                                               | Ne protège pas contre les reprises réseau ni contre un appel direct à l'API. Une règle métier ne doit pas reposer sur l'interface.            |
| **B. Détecter les doublons par le contenu** (même titre, même auteur, dans les 5 minutes)                               | Heuristique fragile : bloque deux vraies demandes identiques, et rate les doublons après 5 minutes. Ne s'applique pas aux changements d'état. |
| **C. Rendre chaque opération naturellement idempotente** (ex. « mettre l'état à X » ne fait rien si l'état vaut déjà X) | Fonctionne pour l'état, pas pour la création ni pour les notes. Masque aussi de vraies erreurs (deux agents qui se contredisent).             |
| **D. Clé d'idempotence + réponse mémorisée, hors transaction**                                                          | Si la demande est écrite mais que l'écriture de la clé échoue, la reprise crée un doublon.                                                    |
| **E. Clé d'idempotence + réponse mémorisée, dans la transaction** ✅                                                    | Retenue.                                                                                                                                      |

## Conséquences positives

- La règle métier « pas de double changement » est garantie côté serveur, quel que
  soit le client.
- Les reprises sont **sûres** : en cas de doute (délai dépassé, 503), le client peut
  toujours réessayer avec la même clé.
- Le client reçoit **la même réponse** que la première fois, il n'a donc pas de cas
  particulier à gérer.
- Il s'agit d'une pratique standard (Stripe, brouillon IETF `Idempotency-Key`), facile
  à expliquer à un autre développeur.
- Elle est testée : `tests/application/use-cases.test.ts` couvre la répétition, les
  envois simultanés, la clé réutilisée et l'échec à mi-transaction.

## Conséquences négatives

- **Stockage supplémentaire** : une entrée par commande. En production, il faudra une
  durée de conservation (ex. 24 h) et un nettoyage. Ce n'est pas fait dans le TP.
- **Le client doit générer et conserver la clé** pendant ses tentatives. Un client
  qui génère une nouvelle clé à chaque essai perd la protection.
- **Réponse figée** : la réponse rejouée reflète l'état au moment de la première
  exécution, pas l'état actuel. C'est le comportement voulu, mais il faut le documenter.
- **Sérialisation** : en mémoire, toutes les commandes passent une à la fois. C'est
  acceptable pour le TP, mais il faudra une contrainte d'unicité sur la clé avec un
  verrou par ligne en SQL pour garder le débit.
- La clé est **globale** et l'empreinte inclut l'auteur : deux utilisateurs qui
  utiliseraient par hasard la même clé recevraient un 409. Le risque est négligeable
  avec des UUID.

## Migration prévue vers SQL

Une table `idempotency_keys(key PRIMARY KEY, fingerprint, response JSONB, created_at)`,
écrite dans la même transaction (`BEGIN … COMMIT`) que la table `service_requests`.
La contrainte de clé primaire remplace la file d'attente pour les envois simultanés.
Seul l'adaptateur change. Le port et les cas d'utilisation restent identiques.
