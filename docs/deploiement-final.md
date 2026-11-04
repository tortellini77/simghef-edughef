# SIMGHEF — procédure canonique de release et de reprise

Cette procédure remplace les descriptions historiques des scripts dans Notion.
Périmètre : dépôt simghef-edughef, trois fronts et API/DB partagés. SIM-PROJECTS exclu.
Elle n'autorise pas une opération de production. La branche de corrections doit
être relue et recettée avant intégration et toute activation.

## Référence et contrôles

- Conserver la référence Notion, la PR, le SHA source et les tags/digests des
  images. Une correction API seule et des fronts plus anciens peuvent être une
  combinaison volontaire : noter chaque composant.
- Node 22.12 ou plus ; environnement de recette identique aux images cible.
- `npm ci`, `npm ci --prefix server/api`, puis `npm run verify`.
- PostgreSQL 16 jetable avec base **simghef_audit**, accessible uniquement en
  loopback sur 55439 ; scripts/testing refuse d'utiliser DATABASE_URL.
- `npm run test:integration` puis `npm run test:browser:fixture` ; SMTP désactivé.
- Audits npm racine et API ; pas de mise à jour forcée sans revue et recette.
- GitHub Actions exécute ces contrôles sur Node 22 et un service PostgreSQL isolé.

## Migrations

Le nom complet SQL identifie une migration. Les préfixes 029 et 030 historiques
sont doubles : ne jamais rejouer des backfills pour compléter artificiellement
le registre. Le registre historique à 39 entrées après 039 est cohérent avec
41 fichiers. Le SQL brut 039 ne se rejoue pas.

La procédure de release actuelle découvre 035 et suivantes et contrôle l'ordre,
les effets connus et l'absence d'état partiel. SQL et registre sont atomiques.
Faire une restauration isolée puis tester le même ensemble de migrations avant
production. Un revert Git ne restaure pas une base.

## Sauvegarde et preuve de reprise

La sauvegarde doit couvrir, de manière coordonnée :

1. PostgreSQL (assets binaires inclus), intégrité gzip et fin de dump ;
2. volume generated_documents, même si l'inventaire est vide ;
3. images précédentes et manifeste des digests ;
4. configuration et secrets chiffrés, conservés hors Git/Notion et hors logs ;
5. configuration du proxy et politique réseau persistante.

Copier le paquet de reprise sur une cible indépendante de la VM. Documenter la
rétention, le chiffrement, la surveillance des échecs et la procédure de lecture
des clés de déchiffrement. Hors VM n'implique pas automatiquement hors site.

Restaurer vers une infrastructure isolée, sans ports publics et worker SMTP
explicitement false. Vérifier schéma/contraintes, inventaire des fichiers,
empreintes, accès synthétiques et version. Mesurer durée de restauration (RTO)
et ancienneté du point récupéré (RPO), puis faire accepter ces valeurs au métier.
Ne pas considérer un simple `gzip -t` comme une restauration.

`scripts/verify-release-backup.py` rejette une sauvegarde/proof de plus d'une
heure et exige une preuve de restauration et d'intégrité appariée au hash,
ainsi qu'une attestation de paquet de reprise. Cette attestation ne remplace pas
l'exercice de restauration. Ne jamais inventer ou recopier une preuve ancienne.

## Préparer, activer, accepter

Le script `scripts/deploy-multisite-to-vm.sh` est hors ligne par défaut (`--plan`).
`--prepare` exige les autorisations explicites et la sauvegarde/proof ; il crée
une release immuable par SHA et construit/valide les images sans stopper les
services. Lire le résultat avant de poursuivre.

`release-multisite-remote.sh activate` exige maintenance approuvée, stoppe les deux
API et leurs workers, contrôle les jobs processing, applique les migrations,
redémarre la nouvelle API worker désactivé puis les fronts. Un échec après l'arrêt
laisse les API arrêtées : choisir explicitement la récupération, pas de restore
automatique d'une base ayant pu recevoir de nouvelles écritures.

Recette : HTTPS des trois domaines, readiness et catalogue, cookies Secure,
connexion admin puis enregistrement/relecture, rôle secrétariat, inscription
participant/invité selon variante, missions formateur, liens documentaires et
refus des accès directs. Confirmer l'absence de l'ancien runtime actif.

`accept` exige l'approbation fonctionnelle ; il active un seul worker puis vérifie
cet état. Observer l'âge de file, les échecs SMTP, disque, mémoire, readiness et
certificats. La liveness `/health` reste indépendante de PostgreSQL ; la readiness
`/ready` dépend de PostgreSQL. Un conteneur unhealthy n'est pas automatiquement
redémarré par Docker `restart: unless-stopped`.

## Réseau et limites

Restreindre les ports 8081–8083 aux reverse proxies autorisés, conserver l'API et
PostgreSQL hors exposition publique. Les CIDR de confiance API se configurent
avec TRUST_PROXY_CIDRS. Les origines publiques configurées sont les seules
utilisées en production pour les liens d'e-mails ; un Host arbitraire n'est pas
accepté. Vérifier la chaîne IP de bout en bout et les limites de débit.

La présence de règles en mémoire ne prouve pas leur réinstallation au boot.
Documenter l'unité/service ou la procédure persistante, puis contrôler un
redémarrage lors d'une fenêtre spécifiquement autorisée. Ne pas activer nftables
ou remplacer les règles globales d'un hôte partagé sans inventaire préalable.

Les limites de ressources Compose sont paramétrables : API_MEMORY_LIMIT,
API_CPU_LIMIT, WEB_MEMORY_LIMIT, WEB_CPU_LIMIT. Mesurer sous charge de recette et
adapter ces bornes ; trois domaines avec API/base communes ne constituent pas
une haute disponibilité. Une réplication doit répondre à des SLO/RPO/RTO acceptés.

## Retour et suivi

Préparer la décision de retour avant activation : images/configuration précédentes,
compatibilité du schéma, sauvegarde et fichiers associés. Si des écritures ont
repris, évaluer leur perte avant toute restauration. Renseigner Notion avec la
PR, le SHA de chaque composant, les migrations observées, tests, recette, date,
responsable et réserves. Ne clore ni la reprise complète ni la persistance réseau
sur la seule réussite de tests locaux.

## Politique Nginx à préserver lors des reconstructions

La recette de reprise a révélé que les images en service contiennent déjà une
politique d'entrée plus stricte que l'ancien modèle du dépôt. Elle est reprise
explicitement dans la branche de corrections : source DSM autorisée, protocole
HTTPS déclaré, hôte public de l'une des trois variantes et une seule adresse
cliente dans X-Forwarded-For. L'en-tête Forwarded est retiré avant l'API.

Les paramètres SIMGHEF_TRUSTED_PROXY_CIDR et SIMGHEF_LOCAL_PROBE_CIDR reprennent par
défaut les adresses observées (192.168.0.3/32 et 172.19.0.1/32). Confirmer leur
attribution/réservation et les adapter si le réseau Docker ou le proxy change.
Le healthcheck local reste possible. Les tests de l'image vérifient le refus
des en-têtes absents, des hôtes inconnus et des listes d'adresses clientes.
Ne pas remplacer cette politique par une simple confiance dans tous les proxies.


## Exercice de reprise applicative sur le serveur actuel

Après autorisation d’exploitation explicite :
`ALLOW_SERVER_RECOVERY_TEST=yes bash scripts/verify-server-recovery.sh /srv/simghef/backups/FICHIER.sql.gz`.
Le script conserve les fichiers sensibles dans un dossier privé du serveur,
sauvegarde images/configuration/fichiers, restaure PostgreSQL et vérifie API et
frontends sans réseau extérieur, puis supprime les services de test. Les garde-fous
refusent une source inattendue ou des ressources insuffisantes. Les secrets ne
sont pas affichés. Les manifestes et journaux privés ne doivent pas être publiés.
Ce test a réussi avec la sauvegarde du 4 novembre ; il n’autorise ni un déploiement
ni une suppression de données de production, et ne prouve pas la reprise du NAS
ou des règles réseau privilégiées après perte de l’hôte.
