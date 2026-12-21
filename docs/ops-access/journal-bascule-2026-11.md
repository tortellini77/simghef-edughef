> **Archive historique.** Journal détaillé de la préparation et de la bascule multisite
> (octobre–novembre 2026), conservé pour traçabilité. La procédure en vigueur est
> [docs/deploiement-final.md](../deploiement-final.md). Ne pas rejouer les commandes ci-dessous.

# SIMGHEF — procédure unique de déploiement

**État actualisé : GO — bascule exécutée le 2 novembre 2026 sous autorisation
explicite. Release 4666fda65cf42aab3cd344ff0e7d35a475798826 acceptée.**

Correctif API administrateur déployé ensuite, le 2 novembre 2026 :
- Commit dédié `bd6668d458484dd2d84111bbf75debe98e422e76` : conservation du
  cookie partagé lorsqu'une session administrateur valide existe dans client-context.
- 12 tests ciblés réussis ; image API construite et démarrage isolé validé avant
  remplacement. Déploiement API seul via Compose existant avec --no-deps --no-build,
  override `/srv/simghef-releases/bd6668d458484dd2d84111bbf75debe98e422e76/api-hotfix.yml`.
  Conserver cet override pour toute future opération API ; ne pas rejouer l'ancienne
  séquence prepare/activate/accept, qui n'est pas la procédure de ce correctif.
- SHA OCI contrôlé et empreinte de coreRoutes.js identique au commit. API healthy ;
  configuration effective, secrets, volume documentaire conservés. Un seul worker true.
- Identifiants de conteneurs et dates de démarrage PostgreSQL et trois frontends
  inchangés. Aucune migration : registre toujours 39 ; file 25 sent / 10 failed.
- Trois domaines : TLS/health OK, client-context anonyme OK, cookie invalide supprimé,
  namespace admin refusé sans authentification. Sessions admin/utilisateur valides
  couvertes par les tests locaux ; aucune session de production fabriquée ou réinitialisée.
- Validation métier restante, à réaliser manuellement : connexion administrateur,
  rechargement, modification, enregistrement et relecture d'une fiche.
- Aucun push effectué. Le commit applicatif est local et son image est déployée.

Compte rendu de l'intervention de production :
- Maintenance par arrêt contrôlé des quatre anciens frontends avant le dump ;
  ancienne API et API multisite ensuite arrêtées par activate avant les migrations.
- Nouvelle sauvegarde : `/srv/simghef/backups/simghef-pre-release-20261102T041423Z.sql.gz`.
  SHA-256 `73a36ebc83c06027a88383d949c18b06bf3a2156f586e6bfd4f01bdb2189faf2`.
  Copie privée hors VM et restauration isolée PostgreSQL 16.13 réussies dans
  `/Users/lyvong/Documents/SIMGHEF-backups/pre-release-20261102T041423Z`.
  Preuve VM : `/home/simghef/.simghef-release-private/restore-proof-pre-release-20261102T041423Z.json`.
  Référence de sauvegarde du stage actualisée avant activate, ancienne référence conservée.
- Réconciliation 033/034 vérifiée puis enregistrée ; 035–039 appliquées et validées.
  Registre final 39 entrées ; aucune contrainte ou index invalide. Comparaison des
  comptages de toutes les tables : seul schema_migrations change (32 vers 39).
- Démarrage initial worker=false puis contrôles réussis sur les trois HTTPS :
  frontend/API, connexion et déconnexion du compte formateur partagé, cookie signé
  utilisable avec Secure/HttpOnly/SameSite=Lax, namespace admin et document historique
  privé refusés sans authentification. Redirections HTTPS correctes et accès directs
  8081/8082/8083 toujours bloqués depuis le Mac.
- Documents persistants de la nouvelle API identiques à la copie préintervention.
  Connexion/authentification SMTP vérifiées avec validation TLS, sans courriel de test.
- accept exécuté après ces contrôles : unique worker actif dans simghef-multisite-api,
  ancien simghef-api arrêté ; ancien simghef-web maintenu arrêté. Nouvelle API et trois
  frontends healthy ; PostgreSQL resté actif sans redémarrage. État du stage : accepted.
- File finale : 25 sent, 10 failed, aucun autre statut. Aucun rejeu ni remise en file.
- Aucun retour arrière, restauration de production, suppression de données ou reboot.
  Compte personnel/admin non testé par connexion faute d'identifiants approuvés ;
  contrôle de refus non authentifié effectué. Persistance réseau au boot non testée
  par reboot. Les anciens liens signés peuvent être invalidés par les nouveaux secrets.

Les états prepared/worker=false et anciens GO/NO-GO ci-dessous sont historiques ;
ne pas réexécuter prepare, activate ou accept pour cette intervention achevée.


État vérifié le 2 novembre 2026 :
- Persistance : unité enabled/active (exited), Docker Requires/After effectifs,
  aucun timer de récupération restant. Reboot réel non testé.
- Stage `/srv/simghef-releases/4666fda65cf42aab3cd344ff0e7d35a475798826`
  construit et marqué prepared par le helper ; ne pas recréer ni relancer prepare.
- API candidate : configuration production et démarrage isolé validés, worker=false.
  Trois images frontend construites, nginx -t réussi, modèle HTTPS embarqué identique
  au candidat (SHA-256 be5706c837e0805a103beccf190adf12b2188bce572052da1998d3f420229bc2).
- Dump : `/srv/simghef/backups/simghef-pre-release-20261101T235246Z.sql.gz`,
  SHA-256 eb9c26f13d4673d81df45d80f896454a4d812de11304b4f9697d9dcae5bfad21.
  Copie Mac privée : `/Users/lyvong/Documents/SIMGHEF-backups/pre-release-20261101T235246Z`.
  GZIP, marqueur final et empreintes conformes ; restauration isolée PostgreSQL
  16.13 réussie, 26 tables, 0 séquence, 32 migrations enregistrées, aucune contrainte
  non validée ni index invalide ; comptages privés conservés. Conteneur temporaire
  et tmpfs supprimés. Aucune migration rejouée.
- Preuve VM : `/home/simghef/.simghef-release-private/restore-proof-pre-release-20261101T235246Z.json`.
  Acceptée par verify-release-backup.py puis par prepare. Validité maximum une heure
  depuis le dump, sans rajeunissement artificiel ; si expirée, actualiser sauvegarde,
  copie et preuve ainsi que la référence scellée avant activation.
- Paquet de reprise précédent : toutes empreintes et sept images actives concordent ;
  configurations/ancien frontend identiques, documents fraîchement recopiés identiques
  aux archives précédentes. recovery-link.json et SHA256SUMS dans le nouveau dossier
  privé relient les artefacts. Les documents restent un instantané en ligne à contrôler
  lors de la quiescence. Reprise complète avec schéma 032 ; aucun rollback applicatif
  seul après 039 réputé sûr.
- Anciennes API toujours démarrées depuis le 11 septembre ; aucune activation.

Les sections historiques ci-dessous expliquent les étapes et anciens blocages ;
leurs mentions « absent », « en attente » et « non installé » sont remplacées par
cet état actualisé. Les étapes 1–4 ont maintenant été réalisées pour ce stage.
La prochaine étape de production reste l'autorisation explicite de coupure,
maintenance des écritures et drainage SMTP ; ne pas exécuter activate automatiquement.
Application épinglée à 4666fda65cf42aab3cd344ff0e7d35a475798826.
Les scripts de cette version sont réutilisés ; aucune modification du code
applicatif. Le seul correctif d'infrastructure candidat est décrit ci-dessous.

## Ce qui reste réellement à régler

1. Sept variables absentes dans les deux API : NODE_ENV, MAIL_WORKER_ENABLED,
   SESSION_COOKIE_SECURE, SESSION_SECRET, FOLLOW_UP_QUESTIONNAIRE_SECRET,
   REGISTRATION_APPROVAL_SECRET, TRAINER_PASSWORD.
2. Le protocole HTTPS est perdu dans les Nginx multisites ($scheme HTTP).
   Les IP sources et le nettoyage des en-têtes du proxy externe restent inconnus.
3. Il faut un dump préintervention récent, vérifié, copié hors VM, sa preuve de
   restauration correspondante et le paquet de reprise images/config/documents.
   La preuve du dump du 29 octobre à 02h ne prouve pas la validité d'un futur dump.

Configurations réellement utilisées, confirmées en lecture seule :
- historique : /srv/simghef/docker-compose.yml charge ./.env.api et ./.env.smtp ;
- multisite : /srv/simghef-multisite/ops/docker/docker-compose.multisite.yml
  charge ./api.env ;
- secrets historiques : fichiers en mode 0664 ; candidat et copies sensibles
  à protéger en 0600. Aucun chmod ni changement de fichier effectué ici.
- Nginx système : /etc/nginx/sites-enabled/simghef, écoute 80 vers 8080.
- Trois Nginx multisites : modèle
  /srv/simghef-multisite/ops/docker/nginx/default.conf.template.
- 57 Go libres ; emplacement de sauvegarde existant accessible à l'utilisateur.

L'arrêt exact prévu reste :
```bash
docker stop --time 60 simghef-api simghef-multisite-api
```
Il est déjà inclus dans activate : **ne pas l'exécuter séparément**.
Les deux schedulers sont intégrés aux anciennes API ; aucune variable ne peut
les désactiver dans leur code actuel.

## Préparation manuelle indispensable, hors coupure

- Constituer un **fichier candidat protégé**, par exemple
  /srv/simghef-release-private/api.env, sans toucher au fichier actif.
  Partir du multisite existant, conserver PostgreSQL/SMTP/CORS valides.
  Ajouter NODE_ENV=production, MAIL_WORKER_ENABLED=false,
  SESSION_COOKIE_SECURE=true ; obtenir les quatre valeurs d'authentification
  manquantes depuis une source approuvée. Aucun secret n'est inventé ici.
  Réutiliser une valeur existante seulement si conforme ; les sept variables
  sont actuellement absentes des environnements inspectés.
- Faire confirmer par l'administrateur du proxy externe : sources effectives
  vues par les conteneurs (y compris NAT), routage des trois domaines et /api,
  écrasement des X-Forwarded-* clients et filtrage des accès directs.
- Le candidat [Nginx HTTPS](../ops/release/nginx-https.conf.example) exige ces
  CIDR explicites. Il transmet HTTPS/443 uniquement si l'entrée est de confiance,
  l'hôte public autorisé, le header protocole exactement https et XFF non vide.
  Les IP transmises ne sont fiables que si l'amont les nettoie. Ne pas mettre
  arbitrairement la passerelle 192.168.0.1 ni un réseau universel dans la liste.
- **Intervention externe :** nécessaire si l'amont ne nettoie pas les en-têtes,
  n'envoie pas HTTPS ou ne restreint pas les accès. Sinon une confirmation et
  un test peuvent suffire ; nécessité exacte non déterminable depuis la VM.
- Figer ce candidat Nginx dans un fichier local rendu, après approbation des
  CIDR. Le marqueur non remplacé rend volontairement le modèle non exécutable.
- Préserver les images précédentes, Compose, configuration protégée et volume
  docker_generated_documents. Ne pas confondre une liste de SHA avec une copie
  utilisable. L'ancienne API n'a pas de volume documentaire monté.
- Prévoir maintenance et drainage des envois ; les anciens secrets implicites
  remplacés peuvent invalider sessions/liens. Ne pas rejouer de courriels.

Ces actions constituent les seuls GO préalables. Le risque root/intégrations
non inspectables, déjà accepté pour le push, doit aussi être maîtrisé ou accepté
explicitement pour l'intervention ; aucun déclencheur automatique n'est identifié.

## Séquence unique — à exécuter seulement après autorisation

Ne pas utiliser le lanceur historique --prepare, qui prend HEAD et relance
les audits locaux. Les vérifications de code déjà réalisées restent acquises.
Utiliser les commandes ci-dessous dans un seul Terminal Mac ; les chemins sont
des exemples explicites à résoudre, jamais des secrets en ligne de commande.

### 1. GO et staging de la version exacte

Exiger : configuration candidate, sources proxy vérifiées, maintenance disponible,
paquet de reprise, espace libre et autorisation. Si un point manque : arrêt.

Sur le Mac, définir les seuls chemins non secrets :
```bash
set -euo pipefail
umask 077
target=simghef-vm
release=4666fda65cf42aab3cd344ff0e7d35a475798826
stage=/srv/simghef-releases/$release
candidate=/home/simghef/.simghef-release-private/api-20261101T212622Z.env
: "${NGINX_CANDIDATE:?Chemin local du Nginx rendu et approuve requis}"
test -f "$NGINX_CANDIDATE"
! grep -Eq '0\.0\.0\.0/0|::/0' "$NGINX_CANDIDATE"
! grep -q '__TRUSTED_INGRESS_CIDRS__' "$NGINX_CANDIDATE"
git cat-file -e "$release^{commit}"
bundle=$(mktemp)
git archive --format=tar "$release" | gzip > "$bundle"
ssh "$target" "umask 077; test ! -e '$stage' && mkdir -p '$stage'"
scp "$bundle" "$target:$stage/source.tar.gz"
ssh "$target" "cd '$stage' && tar -xzf source.tar.gz"
scp "$NGINX_CANDIDATE" "$target:$stage/ops/docker/nginx/default.conf.template"
rm -f "$bundle"
```

Le patch ne touche que les sources **candidates**, pas le proxy actif.
Consigner son empreinte avec le SHA applicatif. La release est « application
4666fda + configuration Nginx approuvée », pas une image identique aux anciennes
images déjà testées. Un stage déjà présent provoque un arrêt ; ne pas l'effacer
aveuglément pour contourner ce contrôle.

### 2. Construire et valider avant tout arrêt

Dans la même session, les commandes distantes suivantes créent uniquement les
images candidates. Le nom de projet reste docker pour conserver les volumes.

```bash
ssh "$target" "cd '$stage'; cat > release-images.yml" <<YAML
services:
  api:
    image: simghef-release-api:$release
  simghef-web:
    image: simghef-release-simghef:$release
  edughef-web:
    image: simghef-release-edughef:$release
  conferences-web:
    image: simghef-release-conferences:$release
YAML
ssh "$target" "STAGE='$stage' CANDIDATE='$candidate' bash -s" <<'REMOTE'
set -euo pipefail
umask 077
cd "$STAGE"
export SIMGHEF_API_ENV_FILE="$CANDIDATE" MAIL_WORKER_ENABLED=false
compose=(docker compose --project-name docker --project-directory "$STAGE/ops/docker"
 --env-file "$CANDIDATE" -f ops/docker/docker-compose.multisite.yml -f release-images.yml)
"${compose[@]}" config --quiet
"${compose[@]}" build > build.private.log 2>&1
docker run --rm --network none --env-file "$CANDIDATE"  -e NODE_ENV=production -e MAIL_WORKER_ENABLED=false  --entrypoint node "simghef-release-api:${STAGE##*/}" checkProductionConfig.js
for site in simghef edughef conferences; do
 docker run --rm --network none --add-host api:127.0.0.1   "simghef-release-$site:${STAGE##*/}" nginx -t > "$site-nginx.private.log" 2>&1
done
sha256sum ops/docker/nginx/default.conf.template
REMOTE
```

Tester aussi le Nginx candidat sur un banc isolé : requête autorisée, source
refusée, header HTTPS absent/usurpé, trois domaines et accès de health local.
nginx -t ne prouve pas la confiance réseau. Arrêt si un contrôle échoue.

### 3. Dump vérifié et copie hors serveur

Avant la coupure, avec maintenance des écritures déjà préparée, créer un nouveau
dump. La sauvegarde n'est pas créée pendant la mission de préparation actuelle.

```bash
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup=/srv/simghef/backups/simghef-pre-release-$stamp.sql.gz
: "${OFFSITE_DIR:?Repertoire Mac protege existant hors VM requis}"
test -d "$OFFSITE_DIR"
ssh "$target" "BACKUP='$backup' bash -s" <<'REMOTE'
set -euo pipefail
umask 077
set -o noclobber
docker exec simghef-postgres pg_dump -U simghef -d simghef | gzip -c > "$BACKUP"
gzip -t "$BACKUP"
sha256sum "$BACKUP"
REMOTE
test ! -e "$OFFSITE_DIR/${backup##*/}"
scp "$target:$backup" "$OFFSITE_DIR/"
remote_hash=$(ssh "$target" "sha256sum '$backup'" | awk '{print $1}')
local_hash=$(shasum -a 256 "$OFFSITE_DIR/${backup##*/}" | awk '{print $1}')
test "$remote_hash" = "$local_hash"
```

La présence sur le Mac prouve une copie hors serveur, pas une protection contre
la perte du Mac. Conserver une copie de reprise selon la politique approuvée.
Vérifier la restauration de ce dump en environnement isolé et produire la preuve
JSON attendue par verify-release-backup.py, associée à **ce** SHA et au paquet
de reprise ; aucune preuve « passed » ne doit être fabriquée. Dump et preuve
doivent dater de moins d'une heure. Si nécessaire refaire la sauvegarde avant
coupure, sans remplacer la précédente.

### 4. Sceller la préparation et point d'arrêt critique avant coupure

```bash
: "${RESTORE_PROOF_FILE:?Preuve JSON revue sur la VM requise}"
[[ "$RESTORE_PROOF_FILE" =~ ^/[-a-zA-Z0-9_./]+$ ]]
ssh "$target" "ALLOW_RELEASE_EXECUTION=yes SIMGHEF_API_ENV_FILE='$candidate' bash  '$stage/scripts/release-multisite-remote.sh' prepare '$stage'  '$backup' '$remote_hash' '$RESTORE_PROOF_FILE'"
```

Le helper réutilise les images déjà construites (build en cache), exécute son
smoke API isolé et vérifie la preuve ; il n'arrête aucun service. Aucun nouvel
audit général n'est lancé. **STOP si la configuration, les images ou la preuve
sont refusées.**

Avant la commande suivante : confirmation opérateur de maintenance, copie hors
serveur vérifiée, drainage SMTP et maîtrise des relances. C'est l'autorisation
de coupure, pas une autorisation déjà fournie dans cette mission.

### 5. Arrêt des deux API, migrations et démarrage sans worker

```bash
ssh "$target" "ALLOW_RELEASE_EXECUTION=yes RELEASE_MAINTENANCE_APPROVED=yes  SIMGHEF_API_ENV_FILE='$candidate' bash '$stage/scripts/release-multisite-remote.sh' activate '$stage'"
```

Cette commande réutilise les contrôles validés : arrêt des deux API, refus d'un
autre worker, contrôle processing, migrations/registre, schéma, démarrage des
trois frontends et de la nouvelle API avec worker=false, health et HTTP local.
PostgreSQL n'est pas redémarré. Une erreur bloque la suite et garde les API
quiescentes selon le helper ; ne pas lancer accept après un échec.

### 6. Point d'arrêt critique avant envois et réouverture

Valider les trois sites en HTTPS, authentification, liens/redirections, cookies
(attributs uniquement), accès aux documents privés et identification IP/protocole
avec en-têtes usurpés. Vérifier la file par comptages ; ne pas réinitialiser
les dix failed ni rejouer les sent. L'ancienne API doit rester arrêtée.

Après validation explicite seulement :
```bash
ssh "$target" "ALLOW_RELEASE_EXECUTION=yes RELEASE_FUNCTIONAL_APPROVAL=yes  SIMGHEF_API_ENV_FILE='$candidate' bash '$stage/scripts/release-multisite-remote.sh' accept '$stage'"
```

Le helper active uniquement le nouveau worker et vérifie son unicité.
Vérifier une dernière fois les trois sites, health et les agrégats de mail ;
réouvrir ensuite les écritures et enlever la maintenance selon la procédure
du proxy approuvée. Ne pas redémarrer l'ancienne API pour rétablir 8080.

## Reprise si échec

- Avant arrêt : garder la production actuelle ; images et stage candidats
  peuvent rester pour diagnostic. Aucune restauration nécessaire si la base
  n'a pas été touchée.
- Après début des migrations : maintenir les deux API arrêtées ; aucun retour
  automatique. Décider correction en avant ou restauration dans un PostgreSQL
  16.13/stockage dédiés, contrôlés, puis bascule coordonnée des applications,
  configuration et documents précédents. Préserver la base migrée.
- Après réouverture : toute restauration perdrait les écritures postérieures
  au dump ; décision explicite sur réconciliation et point de reprise.
  Un courriel envoyé n'est pas annulé par la restauration.
- Pas de retour applicatif seul réputé sûr après 039 : ancien code ignorant
  la classification des documents et la lease processing. Pas de down-migration,
  suppression de colonnes, remise en file ou suppression globale Docker.

## Temps et décision

Budget indicatif **20 à 40 minutes d'indisponibilité des fonctions dynamiques**,
si images, configuration, proxy, dump/copie/preuve et reprise sont prêts avant
la coupure. Estimation de planification, non chronométrée ni garantie.
Construction et sauvegarde/restauration isolée restent hors de ce budget ;
une panne peut prolonger la maintenance jusqu'à la décision de reprise.

**NO-GO aujourd'hui :** obtenir les quatre valeurs approuvées et compléter les
sept paramètres, faire approuver/rendre/tester le Nginx selon le proxy réel,
préparer dump récent/copie hors VM/preuve et paquet de reprise. Aucun
déclencheur automatique avéré n'est ajouté à cette liste de blocages ; root et
intégrations demeurent un risque résiduel déclaré, sans boucle d'audit.

### Contrôles effectués pendant cette préparation uniquement

- Lecture de la configuration Compose résolue depuis les fichiers actifs : les
  sept variables sont aussi absentes sur disque, pas seulement dans les anciens
  conteneurs. Aucune valeur conforme réutilisable n'y a été trouvée pour les
  quatre paramètres d'authentification manquants ; conserver les autres secrets.
- Candidat Nginx testé en Docker local sans réseau/port publié avec un amont
  synthétique : syntaxe, trois domaines, transmission HTTPS/443, health local,
  refus des headers absents/HTTP/hôte inattendu, redirection HTTPS et refus d'une
  source non autorisée même avec des headers usurpés. CIDR de test réservé,
  jamais proposé comme valeur du proxy réel. Les conteneurs ont été supprimés.
- Sept blocs shell de cette procédure contrôlés par bash -n, sans exécution.
- Aucun audit général, test applicatif, build applicatif ou exercice de
  restauration déjà validé relancé. Aucun changement sur la VM ; application
  locale toujours au SHA publié demandé. Les deux nouveaux fichiers restent
  des livrables locaux non poussés.

### Précision Synology DSM — 30 octobre 2026

Les trois domaines ont été sollicités en lecture : les Nginx voient
192.168.0.3 comme source, cohérente avec le NAS confirmé par l'utilisateur.
Confirmer son attribution/réservation dans DSM. La sonde depuis la VM est vue
comme 172.19.0.1, passerelle du réseau Docker 172.19.0.0/16 : le candidat
l'autorise seulement pour le statique, pas comme proxy API. Aucun /16 Docker
ni /24 LAN n'est approuvé globalement. Les instructions antérieures demandant
les CIDR externes sont donc remplacées par cette liste précise observée.

DSM 7 : Panneau de configuration > Portail de connexion > Avancé > Proxy inversé.
Pour les trois règles, source HTTPS:443, destination HTTP:192.168.0.136,
ports respectifs 8083 (SIMGHEF), 8081 (EDUGHEF), 8082 (conférences).
Ne pas créer de règle /api distincte. Associer le certificat couvrant chaque
nom dans Sécurité > Certificat > Paramètres si l'association n'est pas déjà correcte.

En-têtes de REQUÊTE à remplacer, jamais à concaténer :
- Host : nom exact du domaine de la règle ;
- X-Forwarded-Host : même nom fixe ;
- X-Forwarded-Proto : https ; X-Forwarded-Port : 443 ;
- X-Forwarded-For : $remote_addr évalué par Nginx, jamais $proxy_add_x_forwarded_for.

La documentation officielle DSM décrit les règles et l'onglet d'en-têtes,
mais ne garantit pas l'évaluation de $remote_addr dans toutes les versions de
l'interface. Version/build DSM et vérification de la règle générée requis : si
la valeur est littérale, dupliquée ou concaténée, arrêter et faire corriger la
règle par l'administrateur Synology, sans bricoler un fichier DSM généré.
S'il existe un CDN/proxy devant le NAS, $remote_addr peut être cet intermédiaire :
le signaler avant de valider l'identification client.

Le candidat conserve HTTPS/443, contrôle le Host et une IP cliente unique,
supprime Forwarded transmis à l'API et refuse les sources non approuvées.
La liste exacte source/pare-feu doit empêcher un contournement du NAS ; ce
filtrage VM/routeur n'est pas une opération DSM et n'est pas appliqué ici.

Tests à la fenêtre autorisée : trois HTTPS 200 avec certificats valides ;
/api -> Location HTTPS sans port interne ; aucune boucle ; cookies Secure,
HttpOnly, SameSite attendu sans afficher leurs valeurs. Refaire une requête
avec X-Forwarded-For fictif et X-Forwarded-Proto:http : côté API doivent rester
la vraie IP et HTTPS, observés sur un banc de contrôle autorisé. Une requête
LAN directe avec ces headers doit être refusée. La sonde statique locale doit
rester 200 ; elle ne doit pas permettre /api depuis la passerelle Docker.

Sources officielles :
https://kb.synology.com/en-global/DSM/help/DSM/AdminCenter/system_login_portal_advanced?version=7
https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header
Aucune manipulation DSM ou production exécutée.

### Préparation réelle — 1er novembre 2026 (aucune activation)

- Candidat : /home/simghef/.simghef-release-private/api-20261101T212622Z.env,
  répertoire 0700, fichier 0600. Le répertoire privé sous /srv n'était pas
  créable par l'utilisateur ; aucun droit existant n'a été modifié.
- Sept paramètres complétés dans ce seul candidat ; validation exacte réussie,
  PostgreSQL et SMTP identiques aux paramètres actifs, worker=false.
- Quatre valeurs absentes générées indépendamment avec secrets.token_urlsafe(48)
  (source cryptographique système, 384 bits chacune), écrites directement dans
  le fichier protégé. Aucune valeur affichée ni déposée dans Git.

| Paramètre | Rôle | Conséquence à l'activation |
|---|---|---|
| SESSION_SECRET | HMAC des cookies signés admin/utilisateur/formateur/contexte | Anciennes signatures invalidées ; réauthentification à prévoir |
| FOLLOW_UP_QUESTIONNAIRE_SECRET | Signature des liens/tokens de questionnaire de suivi | Liens antérieurs potentiellement invalides ; revue nécessaire sans rejeu de file |
| REGISTRATION_APPROVAL_SECRET | Signature des liens/tokens d'approbation | Liens antérieurs potentiellement invalides ; revue nécessaire |
| TRAINER_PASSWORD | Identifiant secret du compte formateur partagé historique, pas mot de passe des comptes personnels en base | Remplace le fallback à la bascule ; communication par canal de secrets autorisé |

Aucun hash/password de user_accounts ou admin_accounts modifié ; aucun compte
créé. Les comptes restent en base. Les trois secrets de signature ne sont pas
les mots de passe personnels. Ne pas afficher le candidat pour transmettre le
mot de passe partagé : utiliser le gestionnaire de secrets autorisé.

Sauvegarde neuve :
/srv/simghef/backups/simghef-pre-maintenance-20261101T212622Z.sql.gz.
Copie hors VM : /Users/lyvong/Documents/SIMGHEF-backups/ (0700), archive 0600.
SHA-256 identique des deux copies :
d39952ff5250fdf8deeebbfc71e302ab3830d1286e3e759f8c48f6e60f9d42df.
GZIP et fin de dump vérifiés. Restauration de CE nouveau dump seulement dans
un PostgreSQL 16.13 local sans réseau/port/volume persistant : code 0,
26 tables, 32 marqueurs, aucune contrainte non validée ni index invalide.
Conteneur et tmpfs supprimés. Aucune migration rejouée.

Preuve privée : restore-proof-20261101T212622Z.json dans le dossier Mac et
/home/simghef/.simghef-release-private/ sur la VM. Le champ
recovery_bundle_verified reste délibérément false : les anciennes images,
configurations et documents ne sont pas encore réunis et validés comme paquet
complet de reprise. Ne pas basculer ce champ à true sans cette collecte.
La copie sur Mac est hors VM, mais sa pérennité/chiffrement doivent suivre la
politique de sauvegarde. Le script exige une sauvegarde et une preuve de moins
d'une heure ; les rafraîchir si la fenêtre est reportée.

HTTPS : les ports directs 8081/8082/8083 renvoient encore HTTP 200 sur /api/health,
y compris avec headers HTTPS/XFF fournis par le client. C'est l'ancien Nginx,
pas le candidat. Les headers entrants Synology ne sont pas présents dans les
journaux actuels et aucun outil de capture autorisé n'est disponible via le
compte SSH ; aucune instrumentation, installation ou élévation par Docker
n'a été ajoutée pour contourner cette limite. Les trois réglages DSM déclarés
par l'utilisateur sont pris en compte, mais ne prouvent pas l'écrasement de
Host/XFF ni l'absence de doublons. Valider ces deux points côté DSM ou sur le
banc autorisé avant GO. Le candidat reste approprié sous cette condition.

Les dates de démarrage des deux API restent celles du 11 septembre 2026 ;
aucun paramètre candidat n'est activé dans les conteneurs. Ni migration,
redémarrage, déploiement ou modification de configuration active effectué.

Autre prérequis matériel confirmé : /srv/simghef-releases n'existe pas et
l'utilisateur SSH ne peut pas le créer sous /srv. L'administrateur VM doit
préparer ce répertoire, détenu par simghef et protégé, avant la construction
candidate. Aucune modification de droits ou création de ce répertoire n'a été
tentée par élévation. Ce point bloque le lanceur existant, pas le candidat privé.

### Levée des trois blocages — état actualisé

1. /srv/simghef-releases existe maintenant, propriétaire/groupe simghef,
   permissions 0750, écriture confirmée. Aucun sudo ni changement de droits
   exécuté par l'assistant. L'ancien blocage de création est levé.
2. Paquet de reprise hors VM constitué après autorisation explicite des trois
   fichiers .env et des deux dossiers documentaires sensibles :
   /Users/lyvong/Documents/SIMGHEF-backups/recovery-20261101T214008Z.
   Répertoire 0700, fichiers 0600 ; sept manifestes d'images et 125 blobs OCI
   contrôlés, import docker load local réussi sans démarrage, archives Compose,
   configurations, ancien frontend et documents lisibles, dump et empreintes
   réunis. Les overrides d'images et RECOVERY.txt explicitent la reprise avec
   schéma 032 et images précédentes, sans ancien applicatif seul sur 039.
   SHA256SUMS et manifest.json présents. La preuve privée est actualisée avec
   recovery_bundle_verified=true ; sa date de restauration d'origine n'est pas
   artificiellement rajeunie. Actualiser dump/documents si la fenêtre est différée
   ou si les fichiers évoluent avant quiescence. Aucune restauration sur la VM.
3. En-têtes DSM 7.1.1 : vérification réelle encore en attente. Absence d'outil de
   capture et de droit CAP_NET_RAW pour l'utilisateur standard ; aucune élévation
   ou capture Docker privilégiée utilisée pour contourner cette limite.

**Unique intervention administrateur restante pour l'observation**, sans changer
les règles ni services : dans un premier Terminal, faire exécuter par un
administrateur VM la commande suivante (sudo n'a pas été lancé par l'assistant) :

```bash
ssh -t simghef-vm 'sudo python3 /home/simghef/.simghef-release-private/observe-synology-headers.py ops-simghef-20261101-214008'
```

Après capture_ready, dans un second Terminal Mac depuis le dépôt :

```bash
bash ops/release/check-synology-requests.sh ops-simghef-20261101-214008
```

La capture dure au plus 30 secondes, ne retient que ces neuf requêtes synthétiques
sur ens18 depuis 192.168.0.3 vers 192.168.0.136 et les ports 8081/8082/8083.
Elle ne sauvegarde aucun paquet brut et n'affiche ni Cookie, Authorization,
contenu ni trafic tiers. L'IP cliente est résumée par validité/empreinte.
Exiger neuf cas complets, un Host/XFH public exact et XFP=https uniques ; XFF
unique, IP valide, sans marqueur falsifié, même empreinte dans les trois cas
normal/spoof/duplicate de chaque port. Sinon arrêt et correction DSM, sans
installation du candidat. Ce sont des preuves à produire, pas déjà acquises.

**Filtrage préparé, non activé :** sur ens18, VM 192.168.0.136, TCP 8081/8082/8083,
autoriser seulement 192.168.0.3/32 ; préserver connexions établies et administration
SSH. Les sondes depuis la VM restent locales ; 172.19.0.1 n'est autorisé que pour
le statique par le candidat Nginx, jamais comme proxy API. Ne pas approuver un
/24 LAN ou /16 Docker. Backend observé : iptables 1.8.11 (nf_tables).
L'administrateur doit identifier la chaîne Docker effective (DOCKER-USER si
backend iptables, ou chaîne forward appropriée si backend natif nftables),
matcher le tuple de destination ORIGINAL avant DNAT, et préserver les règles
existantes. Une règle INPUT seule ne protège pas ces ports Docker publiés.
Ne pas appliquer de règle avant les neuf observations et validation de la
connectivité NAS ; aucun flush, aucun filtrage activé par cette mission.

Décision : NO-GO fenêtre jusqu'à validation de cette observation, de la politique
de filtrage et de la fraîcheur de la sauvegarde au moment de l'intervention.
Les audits, tests applicatifs, migrations et restaurations déjà validés n'ont
pas été relancés. Les imports Docker locaux concernent uniquement le nouvel
artefact de reprise et ne démarrent aucun service.

### Filtrage réseau — commande unique préparée

Les neuf contrôles d'en-têtes sont déclarés conformes par l'utilisateur ; ils
ne sont pas relancés. Aucun filtrage appliqué pendant cette préparation.

Depuis le Terminal Mac, après lecture des deux scripts locaux :

```bash
/bin/bash ops/release/network-guard.sh --apply
```

Pour l'identification administrateur seule, sans règle ni timer :

```bash
/bin/bash ops/release/network-guard.sh --inspect
```

Le script demande sudo dans le Terminal SSH ; aucun mot de passe ne transite
par le chat ou un fichier. Le lancement sans option affiche seulement le plan.
L'identification définitive n'est pas prétendue acquise ici : la lecture des
règles était refusée à l'utilisateur non privilégié.

Fonctionnement :
- lire les règles réelles et retrouver les DNAT de 8081/8082/8083 ainsi que la
  présence/traversée déclarée DOCKER-USER ou les tables natives Docker ; refuser
  si les trois correspondances ne sont pas identifiées ;
- sauvegarder le ruleset dans un dossier root 0700, fichiers 0600 ; contrôler
  la syntaxe réelle par nft --check, sans appliquer ;
- tester le planificateur systemd et le callback (sonde sans règle), puis armer
  et vérifier un rollback de 300 secondes AVANT toute règle ;
- ajouter atomiquement la seule table inet simghef_ingress_guard. Elle utilise
  forward priorité -10 avec ct status dnat et ports ORIGINAUX conntrack, puis
  input priorité -10 pour le proxy local/IPv6. Elle ne modifie pas les tables
  Docker. Pas de dépendance à l'expression fib, absente du noyau Docker de test ;
- sur ens18 seulement : accepter le NAS IPv4 192.168.0.3 vers les trois ports,
  conserver les flux établis, bloquer les nouveaux accès des autres sources,
  y compris IPv6. SSH, autres ports et trafic interne Docker ne sont pas ciblés ;
- depuis le Mac (source différente du NAS), vérifier HTTPS des trois sites,
  trois connexions TCP directes NOUVELLES bloquées, puis HTTPS à nouveau.
  Un simple HTTP 403 ne compte pas comme un blocage réseau ;
- exiger CONSERVER après réussite ; confirmer par compteurs NAS/refus effectifs
  avant de désarmer le timer. Toute validation refusée laisse ou déclenche le
  rollback ; perte SSH ou arrêt du Terminal laisse agir le timer.

Retour arrière : supprimer uniquement cette nouvelle table remet les règles
antérieures en effet, sans flush global, restauration aveugle d'un ancien état
Docker ou redémarrage. Les snapshots sont conservés pour diagnostic. Les flux
non autorisés déjà établis ne sont pas tués, conformément à la demande.

Les règles confirmées sont uniquement en mémoire : aucune persistance au boot
ni service existant modifié. Une persistance ultérieure demandera une décision
séparée. Aucun déploiement ou migration n'est exécuté par ces scripts.

Validation locale de ce nouveau code : cinq tests ciblés (DNAT, refus des états
inconnus, timer avant règles, portée, mode hors ligne), syntaxe Bash/Python et
aller-retour nftables check/add/delete dans un conteneur réseau isolé. Le test
réel du timer et des chaînes VM est volontairement exécuté sous autorisation
administrateur au lancement, avant filtrage ; il n'est pas présenté comme déjà
réalisé sur la VM.

Références Docker :
https://docs.docker.com/engine/network/firewall-iptables/
https://docs.docker.com/engine/network/firewall-nftables/

### Persistance du filtrage confirmé — préparation du 2 novembre

Runtime confirmé par l'opérateur : transaction `20261101T231831Z-39877`.
Le nouvel installateur `ops/release/network-guard-persist.py` reste **non exécuté
sur la VM** : sudo interactif est nécessaire. Aucun reboot n'a été effectué.

Depuis le dépôt sur le Mac :
```bash
scp ops/release/network-guard-persist.py simghef-vm:/home/simghef/.simghef-release-private/network-guard-persist.py
ssh -t simghef-vm 'sudo python3 /home/simghef/.simghef-release-private/network-guard-persist.py 20261101T231831Z-39877'
```

Il exige la transaction confirmée et la table runtime, en sauvegarde une copie
statique root privée, puis vérifie la syntaxe sans appliquer de règle. Il teste
son callback de récupération avant d'armer un timer de 300 secondes. Ensuite il
installe une unité dédiée et une dépendance Docker Requires/After ; aucun
redémarrage Docker. Le chargeur compare la table existante en ignorant uniquement
handles et compteurs ; si elle est identique, il ne fait rien. Au boot, table
absente, il la crée atomiquement avant Docker, sans dépendre de DNAT déjà présents.
Les trois tentatives systemd récupèrent les échecs transitoires ; en cas d'échec
persistant, Docker ne démarre pas plutôt que publier les ports sans protection.
Aucun ExecStop ne retire le filtrage. nftables.service est ordonné avant le
chargeur ; ne pas activer ultérieurement un gestionnaire qui flush les règles
sans revoir cette intégration.

Pendant l'invite, dans un second Terminal Mac, vérifier les trois HTTPS avec TLS
valide et les trois nouvelles connexions directes refusées :
```bash
/bin/bash -c '
set -eu
for host in simghef.tortellini.ovh edughef.tortellini.ovh edughef.conferences.tortellini.ovh; do
 curl --fail --silent --show-error --connect-timeout 4 --max-time 8 "https://$host/api/health" | python3 -c '\''import json,sys; d=json.load(sys.stdin); sys.exit(0 if d.get("ok") is True and d.get("service")=="simghef-api" else 1)'\''
done
for port in 8081 8082 8083; do
 if curl --silent --connect-timeout 3 --max-time 4 --output /dev/null "http://192.168.0.136:$port/api/health"; then
  echo "ECHEC : accès direct encore ouvert"; exit 1
 else
  code=$?; [ "$code" = 7 ] || [ "$code" = 28 ] || exit 1
 fi
done
echo "Six contrôles réussis"
'
```

Saisir CONSERVER seulement après réussite, avant expiration. Sinon la récupération
retire uniquement la nouvelle intégration de démarrage et recharge systemd,
**en conservant le filtrage runtime validé**. Elle ne restaure jamais globalement
un ancien ruleset Docker et ne redémarre aucun service applicatif. Les artefacts
privés restent disponibles pour diagnostic ; une nouvelle installation refuse
les chemins existants et nécessite leur revue. La validation sans reboot prouve
syntaxe, dépendances, activation et absence de doublons ; elle ne prouve pas un
cycle de démarrage réel. Celui-ci reste à contrôler lors d'un reboot autorisé.
