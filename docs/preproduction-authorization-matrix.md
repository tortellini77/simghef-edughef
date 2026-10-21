# Matrice d'autorisation préproduction

Cette matrice décrit les contrôles serveur attendus. Les entrées marquées
« test unitaire de route » sont couvertes par les tests de handlers ou de
middlewares ; elles doivent encore être rejouées en HTTP derrière le proxy de
préproduction.

| Surface | Anonyme | Participant | Formateur individuel | Jour J partagé | Administrateur | Preuve locale |
| --- | --- | --- | --- | --- | --- | --- |
| Catalogue `GET /formations` | lecture filtrée | lecture filtrée | lecture filtrée | lecture filtrée | données internes | `programRoutesPrivacy.test.js` |
| Mutation programme | refus | refus | refus | refus | autorisé | `programRoutesAuthorization.test.js` |
| Namespace `/admin/*` | refus, sauf login/reset | refus | refus | refus | autorisé | `routeAuthorization.test.js` |
| Inscriptions : liste, décisions, suppression | refus | refus | refus | refus | autorisé | `registrationRoutesAuthorization.test.js` |
| Journal, livraisons, jobs e-mail | refus | refus | refus | refus | autorisé | gardes explicites dans `operationsRoutes.js` |
| Missions formateur | refus | refus | sessions affectées seulement | refus | hors parcours formateur | `trainerPortalRoutes.test.js` |
| Émargement individuel formateur | refus | refus | session affectée seulement | hors parcours individuel | autorisé | `sessionAccessService.test.js` |
| Jour J opérationnel | refus | refus | selon route et affectation | autorisé (compatibilité) | autorisé | `routeAuthorization.test.js` |
| Assets publics de site | lecture | lecture | lecture | lecture | lecture | `uploadAccessAuthorization.test.js` |
| Documents générés / signatures / type inconnu | refus | refus | refus | refus | autorisé | `uploadAccessAuthorization.test.js` |

## Cas nécessitant une décision métier

`document_source` est historiquement utilisé à la fois pour des flyers publics
et pour des documents de formation. Faute de lien de droits persistant par
document et par session, il reste public pour préserver les parcours
existants. Avant préproduction, définir une classification persistée et un
contrôle par affectation ou inscription ; ne pas considérer l'identifiant UUID
comme un contrôle d'accès.

Le compte Jour J partagé est volontairement conservé pour compatibilité. Sa
réduction vers les comptes formateurs individuels affectés nécessite un lot
fonctionnel distinct.

## Validation HTTP préproduction obligatoire

Avec des comptes synthétiques et des cookies séparés, vérifier au minimum les
colonnes de cette matrice pour chaque route sensible. Contrôler le statut HTTP,
l'absence de données dans les réponses refusées, les cookies `Secure` et les
en-têtes CORS via le reverse proxy. Conserver les captures de résultats avec
le SHA déployé.
