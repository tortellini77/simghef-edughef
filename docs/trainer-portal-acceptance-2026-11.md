# Recette du portail formateurs — lots 1 et 2

> **Archive de recette (6 novembre 2026).** Le blocage Jour J décrit ci-dessous a été corrigé
> le même jour par le commit [c956b27](https://github.com/tortellini77/simghef-edughef/commit/c956b27) « Fix assigned trainer access to Jour J ».
> Les recettes suivantes sont dans [trainer-portal-completion.md](trainer-portal-completion.md).

Recette du 6 novembre 2026 sur `main` au commit [fb1f420](https://github.com/tortellini77/simghef-edughef/commit/fb1f420bb9cbe9b06f92478dc80215ef9dc00871). PostgreSQL 16 et API sur la machine locale, Chromium à 390 et 1 280 px, comptes et sessions fictifs, worker SMTP désactivé. [Tâche de recette Notion](https://app.notion.com/p/410bfd4895c58186b42bfe7df4a809dd)

| Contrôle | Résultat observé |
| --- | --- |
| Lot 1 · migrations et socle serveur | Intégration PostgreSQL réussie avec les 41 fichiers SQL jusqu’à 039. Contrôles de sécurité et de file d’envoi couverts par la suite serveur. |
| Lots 1 et 2 · rôle et affectation | Connexion par le formulaire avec un compte individuel. Liste limitée à ses trois missions. Un participant reçoit 403, un anonyme ou le compte partagé 401 sur l’API du portail. Un formateur sans affectation obtient une liste vide et 403 en demandant le détail d’une autre mission. Refus aussi via URL directe. |
| Lot 2 · liste, détail et repas | États à venir, en cours et passée observés. Repas compris, non compris et non renseigné visibles dans le détail. Site et salle affichés lorsqu’ils sont renseignés. |
| Lot 2 · ordinateur et mobile | Connexion et navigation liste/détail testées aux deux largeurs, sans défilement horizontal constaté sur les fiches. |
| Lots 1 et 2 · API Jour J | Écriture et relecture d’un émargement fictif sur la session affectée, refus 403 sur une autre session. |
| Lot 2 · parcours Jour J du formateur individuel | **Échec métier.** La console affiche « Pas de formation prévue ce jour » alors que la session est en cours et visible dans Mes missions. Aucun lien direct vers Jour J trouvé dans le détail de mission. |

`npm run verify` a réussi, avec typecheck, lint, 103 tests serveur, 15 tests Python, contrôles du registre des migrations et builds SIMGHEF, EduGHEF et Conférences. `npm run test:integration` a réussi. Chromium a exécuté les 6 scénarios existants et 6 contrôles ciblés locaux. Parmi eux, un contrôle confirme le défaut Jour J en vérifiant explicitement le message erroné. Lors du premier passage, le scénario métier attendant l’ouverture de la console a échoué.

Le test d’intégration signale aussi une exception dans le traitement de l’e-mail d’annulation lorsque le worker est désactivé. L’annulation et les assertions d’intégration réussissent. Le test SMTP de la suite serveur utilise un serveur local fictif.

## Reproduire le blocage Jour J

1. Initialiser une base jetable avec `scripts/testing/audit-integration.mjs` et sa configuration PostgreSQL de boucle locale. Le script réinitialise le schéma de cette base de test.
2. Affecter le compte individuel `trainer` à une session du jour, entre 00:00 et 23:59 en heure de Paris. Garder une autre session sans affectation pour vérifier le refus.
3. Se connecter, ouvrir `/formateur/missions` et vérifier que la session du jour apparaît. Ouvrir `/jour-j-formateur` puis choisir « Parcours Jour J formateur ».
4. Observer le message « Pas de formation prévue ce jour ». Confirmer qu’avec le même cookie le détail de la mission répond 200 et que l’API d’émargement accepte la session affectée.

Le [composant Jour J](https://github.com/tortellini77/simghef-edughef/blob/fb1f420bb9cbe9b06f92478dc80215ef9dc00871/src/pages/CheckInInstructorPage.tsx#L341) filtre les sessions à partir de `trainerIds`. Le [catalogue](https://github.com/tortellini77/simghef-edughef/blob/fb1f420bb9cbe9b06f92478dc80215ef9dc00871/server/api/routes/programRoutes.js#L33) retire ces identifiants et les profils formateurs des réponses hors session administrateur. Le correctif devra utiliser une source privée d’affectations et conserver cette protection du catalogue.

**Décision de recette** — maintenir les fiches à « À tester » jusqu’au rejeu du parcours Jour J. [Ticket Jour J](https://app.notion.com/p/410bfd4895c5817194a6e74d2d61a025)

## Lot 3

La [fiche Notion du lot 3](https://app.notion.com/p/410bfd4895c581918582e689cdb675d2) définit les audiences de la bibliothèque de formation, les contrôles de téléchargement, le PDF nominatif, l’envoi et la confirmation par version. Elle liste les arbitrages à régler avant codage, dont les droits de gestion des supports, les affectations historiques et le traitement des ordres en cas de changement ou de retrait.
