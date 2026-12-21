# Portail formateurs — préparation, bilan, progression et dossier annuel

Périmètre : SIMGHEF/EduGHEF/Conférences, socle partagé. SIM-PROJECTS exclu.
La sauvegarde NAS indépendante reste à traiter en clôture ; les sauvegardes
applicatives et restaurations isolées précèdent chaque activation.

## Données et accès

Les lectures pédagogiques passent par `/trainer/missions/:sessionId/preparation`.
Le serveur exige un compte individuel formateur et son affectation à cette session.
Seuls nom, prénom et fonction sont retournés. Les e-mails et autres éléments de
rapprochement restent internes. Les homonymes distincts sont conservés ; une
identité ambiguë ne produit aucun résultat attribué arbitrairement.

L'accès expire exactement trois mois calendaires après la fin, en heure de Paris,
avec ajustement de fin de mois. Aucun candidat ni agrégat n'est retourné après
expiration dans cette première version. Une fin ambiguë/inexistante au changement
d'heure bloque la vue jusqu'à correction.

Le pré-test est recalculé depuis les sélections brutes et la définition enregistrée
par le serveur. Le navigateur transmet une signature structurelle de la définition
utilisée ; une divergence empêche de figer une définition comme compatible. Les
réponses historiques sans définition fiable restent non calculables. Les totaux
transmis par le navigateur ne sont jamais utilisés. Les auto-évaluations restent
séparées des connaissances ; questionnaire externe, absent, non-réponse et réponse
partielle sont distingués.

## Fin réelle de session

`training_sessions.end_date` est facultatif. L'absence signifie une session le même
jour, sans supposer une nuit lorsque l'heure de fin précède celle de début. Une
session nocturne ou sur plusieurs jours exige sa date de fin explicite dans le
back-office. Les états, l'expiration, les invitations au bilan et les relances
utilisent cette fin. Une modification de date de fin renouvelle l'ordre de mission.
Les anciens éditeurs qui omettent ce champ préservent sa valeur enregistrée.

## Bilan et progression

Le bilan réutilise `trainer_session_feedback`, unique par session/formateur. Il est
modifiable par le formateur affecté après la fin de session. Satisfaction 1–5,
auto-évaluation, points forts/pistes personnels et organisation sont distincts.

Une action de progression est proposée par le formateur. Les accords séparés du
formateur et du responsable sont indispensables à « Validé ensemble ». Le suivi
passe par En cours, À réévaluer et Atteint, ou Abandonné. Le responsable clôture ;
le formateur ne peut pas s'auto-attribuer un objectif atteint. Chaque transition
conserve acteur, date et note. Les justificatifs PDF sont privés et téléchargeables
uniquement par le propriétaire ou l'administration autorisée.

La gestion administrative des bilans, objectifs et dossiers est dans Utilisateurs /
Comptes, sous la permission serveur `users`. Le rattachement d'une preuve à un
formateur relève séparément de la permission `qualiopi`, depuis Qualiopi. Ce
rattachement ne valide pas la preuve pour un audit.

## Dossier annuel

CV et autorisation sont obligatoires, avec un nouveau diplôme ou une confirmation
explicite qu'il n'y en a pas. Les PDF (10 Mo maximum) sont conservés par versions.
Le formateur soumet ; l'administration valide ou demande des corrections motivées.
Un dossier soumis/validé est verrouillé pour les ajouts ; une demande de correction
le rouvre. Soumissions et décisions conservent leur historique.

## Automatisations

Le worker existant reste unique et conserve SMTP Gmail. La migration 042 enregistre
une date de départ, sans rejouer les anciennes échéances. Les anciennes tâches de
rappel non envoyées sont archivées, les envois passés sont conservés.

- J-30 et J-7 : à partir de 9 h à Paris, si la mission n'est pas déjà confirmée.
- Fin de session : à partir de 18 h et après l'heure de fin réelle.
- J+7 : à partir de 9 h, uniquement sans bilan.
- Dossier annuel : ouverture le 15 janvier, puis rappel par tranche de 15 jours
  jusqu'à soumission. La campagne antérieure au démarrage n'est pas recréée.

Chaque échéance possède une clé métier unique. Les dates et horaires en font partie.
Les conditions sont revérifiées avant envoi : changement de session, retrait,
réponse ou dossier soumis rendent la tâche obsolète. Les reprises SMTP utilisent
les tentatives bornées de la file existante. La protection spécifique contre une
livraison SMTP incertaine de l'ordre de mission reste celle du lot 3 ; les rappels
ordinaires ne constituent pas une garantie de livraison exactement une fois.

## Migrations et recette

041 : définition serveur des pré-tests, sans backfill inventé.
042 : progression, justificatifs, dossiers annuels et historique, lien Qualiopi,
référence de démarrage des automatisations.
043 : date de fin et intégration au versionnage des ordres de mission.

Le runner découvre ces noms complets dans l'ordre, transaction et registre associés.
Le script de reprise vérifie le nombre réellement observé de migrations au lieu
d'une constante historique. Le retour applicatif conserve les colonnes additives ;
il ne restaure pas automatiquement une base ayant reçu de nouvelles écritures.

Vérifications prévues : `npm run verify`, intégration PostgreSQL et recette Chromium
aux largeurs 390/1280, contrôles d'accessibilité et captures. Les preuves exactes de
chaque exécution et la version déployée sont reportées dans Notion.

Pour une nouvelle release, la maintenance arrête l'API avant le dump SQL et la
copie des documents, puis rétablit le runtime précédent après l'essai de reprise.
Le script accepte la copie des fichiers d'un conteneur arrêté. Le paquet reste
privé sur la VM : la destination NAS, ses accès et la garde de la clé doivent
encore être validés avant une copie indépendante.
