# OPS-RELEASE-1 — préparation locale de la release

Ce document décrit du code préparé et testé **localement**, pas un déploiement
exécuté. Aucune connexion à la VM pendant OPS-RELEASE-1, aucun push, aucun
changement de production ou de secret existant.

## Corrections

- L'image API copie tous les modules JS et routes ; son contexte exclut les
  tests, dotenv et dépendances hôte. Installation reproductible avec npm ci.
  NODE_ENV=production est intégré à l'image et explicite dans Compose.
- Un test parcourt les imports runtime ; un autre démarre réellement l'API avec
  une configuration synthétique et une base inaccessible. Le smoke Docker
  démarre l'image sans réseau, port publié, volume ni worker.
- checkProductionConfig.js vérifie la configuration sans afficher les valeurs
  et exige NODE_ENV=production. Les secrets d'exemple sont vides et les anciens
  placeholders sont refusés. Aucun secret réel n'est généré ni remplacé.
- MAIL_WORKER_ENABLED=true/false est obligatoire en production. false bloque
  timer, déclencheurs et appel direct de traitement, tout en permettant la mise
  en file. Les verrous SQL, leases, retries et clés d'idempotence sont conservés.
- /health expose uniquement le booléen mailWorkerEnabled en plus des champs
  existants. Le contrôle Docker recense les API utilisant la base commune :
  une ancienne image sans capacité déclarée est traitée comme incompatible,
  même si quelqu'un lui donne MAIL_WORKER_ENABLED=false.
- Les fichiers de migration 033–039 et le helper validé restent inchangés.
  L'exécuteur de release vérifie l'arrêt des deux API et l'état historique,
  refuse les incohérences, puis applique chaque SQL avec son marqueur dans
  une transaction. Aucun rejeu 001–032 ni marquage de leurs doublons 029/030.

## Configuration à préparer ultérieurement, par l'opérateur autorisé

Le fichier réel existant reste hors Git et n'a pas été lu/modifié pendant ce
travail. Le nouvel exemple ne peut pas servir tel quel de configuration valide.

Variables exigées par le validateur :

- NODE_ENV=production ; MAIL_WORKER_ENABLED=false pendant la transition.
- DATABASE_URL.
- SESSION_SECRET, FOLLOW_UP_QUESTIONNAIRE_SECRET, REGISTRATION_APPROVAL_SECRET :
  au moins 32 caractères, sans valeurs de développement ni placeholders.
- APP_PUBLIC_BASE_URL en HTTPS.
- CORS_ALLOWED_ORIGINS (ou APP_ALLOWED_ORIGINS).
- SESSION_COOKIE_SECURE=true.
- TRAINER_PASSWORD non vide et distinct de la valeur de démonstration.
- ADMIN_BOOTSTRAP_PASSWORD / SECRETARY_BOOTSTRAP_PASSWORD uniquement si un compte
  système absent doit être créé ; ne pas lancer de bootstrap pour ce préflight.

Les paramètres SMTP existants restent nécessaires pour l'envoi. Les paramètres
de lease/idempotence ne sont pas supprimés. Ne jamais « résoudre » un refus en
désactivant NODE_ENV=production.

SIMGHEF_API_ENV_FILE permet de désigner explicitement un fichier existant sans
le copier dans une release. --env-file du CLI Compose gère également les ports
interpolés ; le env_file du service seul ne suffisait pas à cette interpolation.

## Séquence et points d'arrêt

Le lancement sans option de scripts/deploy-multisite-to-vm.sh est un plan
**hors ligne**. Aucun SSH ni Docker n'est invoqué. --prepare est une opération
future explicite ; ne pas l'exécuter pendant un audit.

1. **Préparer** : ALLOW_RELEASE_EXECUTION=yes, --prepare, chemins de sauvegarde,
   empreinte et preuve opérateur requis. Le dépôt source doit être committé,
   sans différences suivies ni fichiers source non suivis. Les contrôles locaux
   passent avant transfert. git archive HEAD fournit le candidat exact.
2. Les sources sont placées dans /srv/simghef-releases/<SHA>, jamais en effaçant
   /srv/simghef-multisite. Les images ont des tags propres au SHA. Pas de
   remplacement des images actives pendant la construction.
3. Construire les quatre images ; valider Compose, les exigences production
   et le démarrage réel de l'API candidate sans réseau ni montage.
4. Vérifier le dump existant, son SHA-256, le GZIP, le marqueur de fin et la preuve
   de restauration correspondante. Dump et preuve doivent dater de moins d'une
   heure. La preuve doit attester le paquet de reprise (images/config/documents).
   Aucune sauvegarde n'est créée par ce script.
5. **Arrêt PREPARED** : les services actifs n'ont pas été arrêtés.
6. **Activer** séparément via release-multisite-remote.sh activate : accord
   RELEASE_MAINTENANCE_APPROVED=yes requis. L'opérateur atteste la maintenance
   HTTP, la maîtrise des automatisations root/externes, le paquet de reprise et
   le retrait de l'ancienne API. Le script revérifie la sauvegarde, arrête les
   deux API, vérifie les workers et l'absence de tâches processing. Il ne remet
   jamais ces tâches à queued.
7. Appliquer les migrations ; vérifier schéma et registre ; démarrer le candidat
   et les trois frontends avec MAIL_WORKER_ENABLED=false. Vérifier health et
   accès locaux. PostgreSQL n'est ni redémarré ni recréé.
8. **Arrêt HEALTHY-WORKER-DISABLED** : validation manuelle obligatoire des trois
   domaines HTTPS, routage /api, cookies, autorisations et documents privés.
   La couche HTTPS externe et l'ancien accès 8080 doivent être traités avant
   validation : l'ancien frontend reste présent, mais son API est arrêtée.
9. **Accepter** séparément avec RELEASE_FUNCTIONAL_APPROVAL=yes : vérifier que
   l'ancienne API est toujours arrêtée et qu'aucun autre worker compatible ou
   inconnu n'est actif, puis recréer uniquement l'API candidate avec worker=true.
   Vérifier health et l'existence d'un unique worker sur la base.
10. Surveiller les traitements et les envois. Ne pas relancer l'ancienne API.

Le projet Compose reste docker, le volume docker_generated_documents est
conservé, et le réseau externe simghef_default reste celui du PostgreSQL
historique. Le script ne modifie pas le Compose historique.

Le changement de phase est enregistré dans release-state. Une phase ratée
n'est pas reprise automatiquement. Après quiescence, un échec arrête l'API
candidate ; il ne redémarre pas l'ancienne API et ne restaure jamais la base.
Les journaux de build, migration et démarrage sont privés (umask 077), sans
diffusion automatique. Les erreurs PostgreSQL peuvent contenir des valeurs :
ne pas publier les journaux bruts.

Les images préalables sont consignées dans previous-images.txt. Cette liste
n'est pas une archive : l'opérateur doit aussi préserver les images réelles,
fichiers Compose, configuration protégée, sources précédentes et documents
avant d'attester le paquet de reprise.

### Preuve opérateur de sauvegarde

JSON non secret, préparé uniquement après un essai réussi sur la sauvegarde
préintervention, sans y mettre d'identifiant ou de données métier :

```json
{
  "backup_sha256": "<empreinte SHA-256 exacte>",
  "postgres_major": 16,
  "restoration": "passed",
  "logical_integrity": "passed",
  "recovery_bundle_verified": true,
  "verified_at": "<date ISO 8601 avec fuseau>"
}
```

Ce fichier est une attestation opérateur, pas une preuve cryptographiquement
signée de l'exécution des tests. Son contenu doit être revu avec les résultats
de restauration. Le rapport OPS-RESTORE-1 sur l'archive quotidienne ne constitue
pas une preuve pour un nouveau dump préintervention.

## Reprise et conséquences de 039

**Avant migration :** une erreur de build, configuration ou preuve de sauvegarde
arrête prepare sans arrêter les API. Les sources/images actives restent intactes.

**Après début de migration :** garder les deux API et workers quiescents.
Une migration et son marqueur sont atomiques, mais les cinq migrations ne
forment pas une transaction globale : un échec tardif peut laisser les étapes
précédentes appliquées. Ne pas effacer des marqueurs ni lancer les anciennes
images pour contourner cet état.

Deux décisions possibles, prises explicitement par l'opérateur :

- corriger en avant sur l'état établi et reprendre après validation ;
- restaurer le dump préintervention dans un PostgreSQL 16.13 et stockage dédiés,
  vérifier registre/schéma/comptages, puis basculer les deux API vers cette base
  avec le paquet applicatif/configuration/documentaire précédent. Préserver la
  base migrée pour diagnostic. Aucun écrasement de tables ni suppression du
  stockage de production n'est automatisé.

**Après réouverture des écritures :** restaurer le dump perdrait les écritures
postérieures. Il faut décider du point de reprise et de leur réconciliation.
Les courriels déjà envoyés ne sont pas annulés par une restauration ; la file
ne doit pas être rejouée sans contrôle des envois.

**Retour applicatif seul après 039 : non considéré sûr.** Les colonnes additives
peuvent être tolérées syntaxiquement par l'ancien code, mais celui-ci ignore
document_visibility et les liens programme/session : la politique de
confidentialité ne serait plus appliquée selon les mêmes règles. Il ignore
aussi les leases/status processing introduits par les migrations de courriels,
ce qui peut laisser des traitements bloqués ou provoquer des reprises
incompatibles. L'ancien frontend peut également dépendre d'autorisations
désormais refusées. Aucune suppression automatique des colonnes ou contraintes.

## Validation locale

- npm run test:server : 84 tests réussis, dont démarrage réel local de l'API.
- npm run typecheck:full : réussi.
- npm run lint : réussi.
- build:simghef, build:edughef, build:conferences : réussis.
- npm run test:release : contrôles bash -n, 13 tests Python et tests shell du
  helper. Scénarios : étapes ordonnées, refus avant arrêt, échec de migration
  laissant les API arrêtées, validation fonctionnelle obligatoire, preuve de
  sauvegarde et vérification des workers. Docker/SQL sont des doubles locaux
  pour ces tests d'orchestration ; ce n'est pas une simulation de production.
- Docker Desktop local démarré ; image API arm64 réellement construite, puis
  démarrée sans réseau/volume/port, avec vérification du packaging, de health,
  du worker désactivé et du refus d'une configuration invalide.
- Image API linux/amd64 réellement construite et démarrée sous émulation locale :
  mêmes contrôles réussis. Validation Compose avec fichier synthétique : réussie.
- ShellCheck non installé ; vérifications bash -n et tests exécutables utilisés.

Aucun test de restauration déjà validé n'est relancé. L'enrobage transactionnel
du nouvel exécuteur et sa bascule complète sur la VM n'ont pas été exercés sur
une copie restaurée pendant cette tâche.

## Risques encore ouverts

- Configurations et secrets réels à préparer sous autorisation distincte.
- Crontab root, intégrations extérieures et proxy HTTPS à confirmer.
- Compatibilité des parcours réels et traitement de l'ancien accès 8080.
- Sauvegarde préintervention récente, copie hors VM et paquet documentaire de
  reprise restent des prérequis opérateur.
- npm ci, pendant le build, signale 5 vulnérabilités des dépendances verrouillées
  (1 modérée, 3 élevées, 1 critique). Pas d'audit général relancé ni de mise à jour
  automatique des dépendances ; applicabilité et remédiation à traiter avant GO
  production. Ce décompte ne prouve pas une exploitabilité dans cette API.
- L’arrêt gracieux de 60 secondes ne prouve pas l’absence d’un envoi SMTP
  historique en cours ; une décision de drainage/réconciliation reste requise
  avant bascule. Une lease SQL ne garantit pas un envoi SMTP exactement une fois.
- Les contrôles de worker sont des photographies, pas un verrou empêchant un
  administrateur ou une automatisation externe de relancer l'ancienne API.
- Les binaires de base node:22-alpine et les dépendances natives doivent être
  revalidés lors d'une reconstruction ultérieure ; les tags restent évolutifs.

GO pour poursuivre la préparation locale ; **NO-GO pour une intervention de
production tant que ces points ne sont pas levés**. Aucune autorisation de push
ou de déploiement n'est déduite de ce travail.

## Clôture de validation

Commits de code locaux : b957d5b (image/configuration/workers) et 61b317b
(séquence de release et contrôles). Aucun push.

Image de validation arm64 :
sha256:d9e48ade61a14ae2b80b4bdd92698f2a9bf92be41d3a1a426797cdbfa2afe739.

Image de validation amd64 :
sha256:54ce73594ffa17607f865ecf8b29cb74b05fd3b9a993e7681ce6f8d7dceccc52.

Les deux images restent disponibles localement ; les conteneurs de test ont
été supprimés par leurs nettoyages ciblés. Docker Desktop a été démarré
localement pour ces tests et reste disponible. Aucun volume de test persistant
n'a été créé. Aucun conteneur/volume de production n'a été touché.

Les tests impossibles/non effectués sont distingués : ShellCheck absent ;
aucune validation sur la vraie configuration secrète, aucun essai de bascule
sur la VM et aucun nouvel essai de restauration. Ces derniers restent hors du
périmètre local autorisé, et ne sont pas présentés comme réussis.
