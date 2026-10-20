# Persistance des personnalisations de questionnaires

## Statut

L'anomalie décrite ci-dessous a été corrigée dans le lot QP-1. La description du comportement défectueux est conservée pour expliquer les tests de non-régression et la compatibilité historique.

## Comportement antérieur

L'interface d'administration manipule, pour chaque entrée de `questionnaireOverrides`, les champs `isActive` et `knowledgeAudiences`. Ils sont présents lors de la création d'une configuration, conservés dans l'état du formulaire et restaurés lors du chargement d'un programme.

Lors de la sauvegarde, `buildProgramFromForm` reconstruit toutefois chaque personnalisation avec seulement :

- `stage`, `sourceMode` et `externalUrl` pour une source URL ;
- `stage`, `sourceMode` et `definition` pour une source importée ou générée.

Les champs `isActive` et `knowledgeAudiences` ne sont donc pas transmis au backend. Le normaliseur serveur applique alors les valeurs prévues pour des champs absents :

- `isActive` devient `true` ;
- `knowledgeAudiences` devient `undefined`.

La sérialisation en base et la relecture conservent ces valeurs normalisées. Aucune autre source ne restaure les valeurs auparavant sélectionnées dans le formulaire.

## Conséquences

Une configuration explicitement désactivée peut redevenir active après la sauvegarde du programme. Pour les pré-tests et post-tests, cela peut faire réapparaître l'étape correspondante dans le parcours Jour J.

Une sélection explicite des publics `medical` ou `paramedical` peut également être perdue. La génération exécutée avant la sauvegarde reçoit encore la sélection courante, mais une édition ou une génération ultérieure repart du comportement par défaut au lieu de la sélection persistée attendue.

Les programmes historiques qui ne possèdent pas ces champs conservent leur comportement actuel : questionnaire actif par défaut et audiences non renseignées. L'anomalie affecte la conservation d'une valeur explicite lors d'une nouvelle sauvegarde ; elle ne démontre pas une modification spontanée des programmes qui ne sont pas sauvegardés.

## Tests de caractérisation

Les tests de `server/api/questionnaireContracts.test.js` vérifient désormais que `buildProgramFromForm` conserve les deux champs pour les sources URL, importées et générées, y compris après une nouvelle sauvegarde. Ils vérifient aussi qu'un `isActive: false` conservé retire bien l'étape Jour J, tandis qu'une valeur historiquement absente garde le comportement actif par défaut.

Les tests de `server/api/payloadNormalization.test.js` démontrent que le backend applique les valeurs par défaut lorsque les champs sont absents et conserve correctement `false`, une audience renseignée et un tableau vide lorsqu'ils sont explicitement transmis.

Un test de persistance avec un client SQL contrôlé vérifie également la valeur JSON transmise à la requête d'écriture et sa relecture, sans modifier une base PostgreSQL.

Les contrôles QP-1 exécutés comprennent le rapport TypeScript, ESLint, les tests serveur complets, le build Vite et `git diff --check`. Les tests serveur couvrent aussi la conservation des audiences lors d'une génération de questionnaire sans appel à un fournisseur IA externe.

## Correction appliquée

`buildProgramFromForm` sérialise explicitement `isActive` et `knowledgeAudiences` pour chaque mode de source au moyen d'un helper typé. Les valeurs `false`, `true`, `[]` et les audiences renseignées sont conservées jusqu'au backend, dans la représentation JSON persistée et lors de la relecture.

Pour une configuration historique sans `isActive`, la sauvegarde conserve le comportement actif par défaut. Une absence de `knowledgeAudiences` reste une absence de ciblage explicite ; elle n'est pas transformée en tableau vide.

## Limite de validation avant déploiement

Aucun test PostgreSQL réel n'a été exécuté dans QP-1 et aucune donnée locale ou distante n'a été modifiée. Le test de persistance utilise un client SQL contrôlé qui reproduit l'écriture JSON et la relecture effectuées par `upsertProgramWithSessions`.

Avant un déploiement en production, une validation sur une base PostgreSQL locale ou éphémère devra confirmer, dans une transaction dédiée et réversible, la sauvegarde puis la relecture de configurations désactivées, d'audiences ciblées et d'un tableau d'audiences vide. Aucun changement de schéma ni migration n'est nécessaire pour cette correction.
