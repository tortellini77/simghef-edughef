# Persistance des personnalisations de questionnaires

## Comportement actuel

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

Les tests de `server/api/questionnaireContracts.test.js` démontrent que `buildProgramFromForm` omet actuellement les deux champs et qu'un `isActive: false` persistant retire bien l'étape Jour J, tandis qu'une valeur absente la laisse active.

Les tests de `server/api/payloadNormalization.test.js` démontrent que le backend applique les valeurs par défaut lorsque les champs sont absents et conserve correctement `false`, une audience renseignée et un tableau vide lorsqu'ils sont explicitement transmis.

Ces tests décrivent le comportement actuel. Ils ne constituent pas une validation du comportement souhaité.

## Correction fonctionnelle proposée

Un lot distinct devra faire évoluer `buildProgramFromForm` afin de sérialiser explicitement `isActive` et `knowledgeAudiences` pour chaque mode de source. La correction devra remplacer le contrat actuellement incohérent par un helper typé et vérifier le parcours complet : formulaire, payload, normalisation serveur, persistance, relecture, parcours Jour J et génération de questionnaires.

Cette correction devra préserver les valeurs par défaut des programmes historiques dont les champs sont réellement absents. Elle n'est pas incluse dans TS-3C4.
