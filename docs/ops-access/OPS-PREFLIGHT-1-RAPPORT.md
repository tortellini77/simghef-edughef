# OPS-PREFLIGHT-1 — 29 octobre 2026

Vérifications en lecture seule par SSH `simghef-vm`, hostname et utilisateur
`simghef`. Aucun push, merge, déploiement, migration, sauvegarde, restauration,
redémarrage ou changement de production. Aucun test OPS-RESTORE-1 relancé.

## Décisions

**Push main : NO-GO conservatoire pour l'instant.** Aucun déclencheur de mise à
jour identifié dans les éléments accessibles ou dans GitHub. La crontab root
est illisible et `sudo -n crontab -l` est refusé ; les intégrations extérieures
ne sont pas intégralement inspectables. L'absence absolue d'automatisation n'est
donc pas établie. Il ne s'agit pas de la découverte d'un déclencheur actif.

**Déploiement : NO-GO.** L'image locale prévue omet deux modules importés ;
les paramètres de production requis ne sont pas prêts ; deux anciens workers
partagent la base ; le plan de retrait/évolution de l'API historique, le contrôle
du proxy externe et le retour arrière doivent être arrêtés avant intervention.
Le GO technique des migrations obtenu dans OPS-RESTORE-1 reste acquis pour la
sauvegarde testée ; il ne valide pas le paquet applicatif.

## Architecture constatée

| Composant | Source et image exécutée | Accès / persistance |
|---|---|---|
| PostgreSQL 16.13 `simghef-postgres` | Image `760ea41aae12…`, Compose `/srv/simghef/docker-compose.yml` | Base commune `simghef`, bind `/srv/simghef/data/postgres` → `/var/lib/postgresql/data`, port hôte `127.0.0.1:5432` |
| Ancienne API `simghef-api` | Source `/srv/simghef/api`, image `d383261e66dc…`, Compose historique | `postgres:5432/simghef`, réseau `simghef_default`, port 3000 non publié, aucun montage persistant |
| API multisite `simghef-multisite-api` | Source `/srv/simghef-multisite/server/api`, image `870ce3a7b315…` | `simghef-postgres:5432/simghef`, réseaux `docker_default` et `simghef_default`, port 3000 non publié |
| Ancien frontend `simghef-web` | Nginx `65645c7bb6a0…`, fichiers `/srv/simghef/app` | Port 8080 ; `/srv/simghef/nginx/default.conf` monté en lecture seule ; `/api/` → ancienne API |
| SIMGHEF multisite | `simghef-multisite-simghef-web`, image `7af1407bf2a4…` | Port 8083, `/api/` → API multisite |
| EDUGHEF | `simghef-multisite-edughef-web`, image `eb2427f56b53…` | Port 8081, `/api/` → API multisite |
| Conférences | `simghef-multisite-conferences-web`, image `121097aee0a5…` | Port 8082, `/api/` → API multisite |

Les quatre ports frontend sont publiés sur toutes les interfaces IPv4/IPv6.
Leur accessibilité depuis Internet dépend des équipements amont, non déduite
de cette publication. Les deux API ciblent le même conteneur PostgreSQL :
`postgres` et `simghef-postgres` sont ses deux alias sur `simghef_default`.
Les paramètres de connexion ont été analysés sans afficher les identifiants.
Les connexions PostgreSQL sont intermittentes : la photographie de
pg_stat_activity n'a montré que la session de contrôle ; elle ne prouve pas
une activité simultanée des deux API.

Le volume `docker_generated_documents` de l'API multisite est monté sur
`/app/generated-documents`. Docker indique comme source
`/var/lib/docker/volumes/docker_generated_documents/_data`. Ce chemin hôte
n'est pas directement inspectable par l'utilisateur SSH ; son absence ne doit
pas être déduite d'un test d'accès utilisateur. L'ancienne API ne dispose pas
d'un montage équivalent : les éventuels fichiers de sa couche écrivable ne
sont pas couverts par la seule sauvegarde PostgreSQL.

Le Compose multisite réel est
`/srv/simghef-multisite/ops/docker/docker-compose.multisite.yml`, projet Docker
`docker`. Le projet historique est `simghef`. Ces noms doivent être conservés
pour éviter de créer d'autres réseaux ou volumes lors d'une intervention.

### HTTPS et routage

Les trois domaines répondent HTTP 200 en HTTPS avec vérification TLS réussie,
IP distante `176.132.104.154`, en-tête serveur `nginx` :

- `simghef.tortellini.ovh` : HTML identique au port 8083.
- `edughef.tortellini.ovh` : HTML identique au port 8081.
- `edughef.conferences.tortellini.ovh` : HTML identique au port 8082.

Ces égalités d'empreintes confirment les pages servies, pas toutes les règles
de routage de l'API. La VM n'écoute pas sur 443. Son Nginx système écoute sur
80 et son vhost SIMGHEF cible **8080**, alors que le domaine HTTPS public sert
le frontend **8083**. La terminaison TLS est donc extérieure à cette VM ;
l'équipement exact et ses règles ne sont pas accessibles ici. L'exemple Caddy
du dépôt n'est pas le proxy actif observé sur la VM.

Les Nginx multisites réécrivent `X-Forwarded-Proto` avec leur `$scheme` HTTP.
La future configuration doit imposer les cookies Secure et établir la chaîne
de confiance proxy ; l'en-tête reçu de l'amont ne suffit pas dans cet état.

## Versions réellement exécutées et comparaison

Pas de dépôt Git exploitable dans les deux répertoires déployés, ni de label
OCI revision/version sur les deux images API : **SHA Git déployé inconnu**.
Les identifiants d'images ci-dessus constituent les références réelles connues.

Marqueurs sur disque : ancien frontend et `server/deploy-version.txt`
`2026-06-19T09:54:41Z` ; racine multisite `2026-09-05T22:39:28Z`.
Le marqueur `server/deploy-version.txt` multisite contient encore la date de
juin : ces fichiers ne prouvent ni un commit ni une version complète.

Les 26 fichiers JS exécutés de chaque API correspondent aux fichiers de son
contexte de build sur disque. Comparaison au HEAD local
`5b23d72a74b3a4ac08552df99145d51eaf79919e` : 13 identiques, 13 différents et
5 modules du HEAD absents dans chaque runtime. Les deux API diffèrent aussi
d'origin/main. Détail :
[OPS-PREFLIGHT-1-code-comparison.json](OPS-PREFLIGHT-1-code-comparison.json).

Les frontends sont identifiés par image et page servie ; aucune correspondance
exacte à un commit source n'est attestable à partir des métadonnées présentes.

## Automatisations

- Crontab utilisateur : sauvegarde à **02:00 chaque jour**, script
  `/srv/simghef/backup-postgres.sh`, journal sous `/srv/simghef/backups`.
- Timers système visibles : entretien Debian, rotation de journaux, trim,
  sauvegarde des métadonnées dpkg ; aucun timer de déploiement identifié.
- Aucun timer utilisateur. Tâches périodiques système lisibles examinées :
  aucun marqueur Git/Docker/déploiement identifié.
- Aucun Watchtower, Diun ou conteneur récepteur de webhook identifié dans les
  conteneurs présents ; aucun service/processus de déploiement évident observé.
- Les scripts deploy-to-vm et deploy-multisite-to-vm présents sont des outils
  manuels ; aucun appel planifié identifié dans le périmètre accessible.
- Politique des API : `unless-stopped`, qui redémarre un conteneur mais ne
  récupère pas du nouveau code après un push.
- **Les deux API lancent un scheduler de courriels.** Leurs anciennes files
  sélectionnent queued sans advisory lock, FOR UPDATE, processing ou lease.
  Risque de traitement concurrent à maîtriser ; aucun double envoi vérifié ici.

GitHub relu avec l'authentification existante : main reste
`7418e88a348bb0eeee1441cc1e20a5aa54e5e302`, zéro workflow, webhook,
environnement, déploiement et deploy key. Protections/rulesets : 403,
fonctionnalité indisponible pour ce dépôt privé selon la réponse GitHub.
Inventaire des applications/intégrations extérieures incomplet.

Limites explicites : crontab root inaccessible, pas de sudo non interactif,
pas d'accès à l'équipement HTTPS externe. Aucun contournement tenté.

## Paquet de déploiement et incompatibilités

1. **Blocage certain de l'image HEAD :** `server.js` importe
   `./routeAuthorization.js` et `./productionConfig.js`, mais le Dockerfile
   ne les copie pas. L'image construite avec ce Dockerfile échouera au
   démarrage par module introuvable. Constat statique, aucune image construite.
2. `NODE_ENV` est absent dans les deux API. Le validateur production du HEAD
   serait donc inactif sans configuration explicite. En l'évaluant en mémoire
   avec NODE_ENV=production, il refuse les trois secrets de session/signature,
   SESSION_COOKIE_SECURE et TRAINER_PASSWORD. Aucune valeur affichée. Ne pas
   contourner le validateur en conservant NODE_ENV indéfini.
3. Le script local partage le helper et découvre bien 035–039 : chaîne SQL
   validée par OPS-RESTORE-1. Il réconcilie 033 par une sonde et marque 034
   comme remplacée par 037 sans les vérifications complètes de l'essai.
   Il faut confirmer les effets historiques vivants avant intervention.
4. Le script présent sur la VM est ancien : pas de helper ni prise en charge
   de 039 détectée. **Ne pas lancer ce script serveur comme substitut au local.**
5. Le script local migre **avant** de construire et ne suspend ni l'une ni
   l'autre API. Il détruit les anciens fichiers source multisites avant ces
   opérations (api.env préservé séparément), sans sauvegarde automatique ni
   retour arrière. Une construction ratée laisserait le nouveau schéma avec
   les anciennes applications et les sources précédentes supprimées.
6. Les SQL et leurs marqueurs sont exécutés séparément, sans transaction
   globale de déploiement. ON_ERROR_STOP arrête l'enchaînement, mais n'annule
   pas les instructions SQL précédemment validées. Aucun SQL inverse testé.

Les migrations nécessaires restent 033/034 à réconcilier puis 035–039 ; le
registre de production compte toujours 32 entrées au dernier contrôle
OPS-RESTORE-1. Il doit être relu juste avant toute intervention : le préflight
ne garantit pas l'absence de changement ultérieur.

Les modifications 035–039 sont principalement additives, et les données
historiques ont été préservées lors de l'essai. Cela ne prouve pas une
compatibilité applicative complète : l'ancienne API ignore document_visibility
et les leases processing ; elle ne peut pas appliquer la politique de
classification 039, et le nouveau code ne corrige pas son worker restant actif.
Un retour de l'ancien frontend vers une API durcie peut aussi changer les
réponses d'autorisation : compatibilité des parcours non testée ici.

Périmètre envisagé : API multisite et trois frontends, PostgreSQL sans changement
de version. L'API historique doit faire l'objet d'une décision explicite
(retrait contrôlé après vérification de ses accès, ou adaptation validée).
La laisser inchangée sur la même base n'est pas une clôture acceptable.

## Sauvegarde et capacité de reprise

Sauvegardes SQL texte via pg_dump pipé dans gzip ; 31 archives PostgreSQL
présentes, du 29 septembre au 29 octobre, environ 26,6 Mo chacune. Rétention
par `find ... -mtime +30 -delete` sur le motif PostgreSQL : environ un mois,
selon les jours entiers de find. Une vieille archive complète d'avril subsiste
hors de ce motif ; elle n'est pas un paquet de retour arrière récent validé.

Stockage `/srv/simghef/backups`, sur le même système de fichiers que la base :
pas de preuve de copie hors VM dans le périmètre examiné. Script exécutable,
répertoire accessible en écriture, 57 Go libres : sauvegarde immédiate
techniquement possible, **non exécutée** pendant ce préflight.

Le script active set -e, mais pas pipefail, écrit directement le fichier final,
sans mktemp, contrôle gzip, empreinte ou restauration d'essai. Une erreur du
pg_dump peut être masquée par le succès de gzip. Pour la future sauvegarde
préintervention, contrôler séparément les codes de retour du pipeline, le GZIP,
l'empreinte, le registre et la restauration isolée. Ne pas déduire la validité
des anciennes archives de leur seule présence.

Preuve de restauration disponible : OPS-RESTORE-1 pour l'archive du 29 octobre,
validée et migrée en PostgreSQL 16.13 isolé. Aucun exercice de restauration sur
production ni bascule complète API/proxy n'a été réalisé. La sauvegarde SQL ne
couvre pas les documents du volume Docker, le code, le proxy ou les secrets.

## Plan futur ordonné — non exécuté

1. **P0 — lever les blocages sans toucher à la production :** compléter le
   paquet Docker, vérifier son démarrage dans un environnement distinct,
   préparer les paramètres production, décider du sort de l'API historique,
   identifier la terminaison HTTPS et ses routes /api. Faire vérifier la
   crontab root et les intégrations extérieures par leur administrateur.
   Arrêt si une de ces conditions manque ; réévaluer séparément le GO push.
2. **P1 — figer les références :** SHA candidat, images exactes et manifestes,
   Compose/project names, empreintes SQL, paquet précédent, configurations
   protégées. Construire/valider les nouvelles images avant toute migration.
   Préserver les anciennes images par références immuables ; ne pas compter
   sur les tags docker-api et docker-*-web qui seront réutilisés.
3. **P2 — préparer la maintenance :** accord d'intervention distinct, maîtrise
   des accès HTTP aux deux stacks et des deux workers. Les API doivent être
   quiescentes avant migration, y compris l'ancienne API accessible via 8080.
   Ne pas arrêter PostgreSQL pour faire le dump logique. Pas de poursuite si
   les écritures et traitements externes restent incontrôlés.
4. **P3 — sauvegarde préintervention :** nouveau dump avec contrôles explicites,
   restauration isolée vérifiée, sauvegarde cohérente du volume documentaire,
   registre/schéma et paquet de retour arrière. Conserver hors de l'arborescence
   que le script de déploiement supprime. Arrêt si une preuve manque.
5. **P4 — contrôle d'état :** relire le registre et les effets 033/034 et
   035–039 ; accepter uniquement l'état connu testé ou documenter sa différence.
   Ne jamais rejouer 001–032, notamment les deux fichiers secondaires 029/030.
6. **P5 — migrations seules :** réconcilier uniquement les effets vérifiés,
   appliquer la chaîne validée, vérifier marqueurs, neuf colonnes, contraintes,
   index et invariance des anciennes données. Toute erreur SQL bloque la suite ;
   ne pas redémarrer les anciennes API pour « voir si cela passe ».
7. **P6 — application :** démarrer la nouvelle API et les frontends avec les
   références préconstruites, traiter l'ancienne API selon la décision P0,
   conserver les volumes existants. Vérifier health, authentification, cookies,
   autorisations des documents et routage externe. Ne pas utiliser le script
   monolithique actuel sans traiter son ordre migrations/build et sa reprise.
8. **P7 — réouverture :** un seul mécanisme cohérent de traitement des courriels,
   validation des trois sites et du domaine historique, puis réouverture
   contrôlée des écritures. Surveiller erreurs SQL et tâches processing sans
   afficher données personnelles ni journaux sensibles. Conserver les preuves
   et les ressources de retour jusqu'à acceptation.

## Retour arrière futur — non exécuté

- **Avant migration :** conserver/reprendre les images et fichiers précédents,
  sans restauration de base si elle n'a pas changé. Vérifier le routage avant
  réouverture.
- **Après migration, avant réouverture :** maintenir les deux API et workers
  quiescents. Restaurer le dump préintervention dans un nouveau PostgreSQL 16.13
  et stockage dédiés, vérifier schéma/registre/comptages, puis effectuer une
  bascule de connexion/réseau contrôlée avec les images et configurations
  précédentes. Préserver le stockage de la base migrée pour diagnostic ; ne
  pas restaurer par-dessus ses tables ni supprimer son bind de production.
  Coordonner les deux API, puisqu'elles partagent la base. Restaurer aussi le
  volume documentaire cohérent si la release l'a modifié.
- **Après réouverture :** même procédure, mais la restauration du dump ferait
  perdre les écritures postérieures. Arrêt pour décision explicite sur le point
  de reprise et la réconciliation. Un courriel déjà envoyé n'est pas annulé par
  une restauration ; éviter de rejouer la file restaurée sans réconciliation
  des envois. Aucun RPO nul n'est garanti ici.
- **Retour applicatif seul après 039 :** pas accepté comme retour sécurisé
  automatique. L'ancien code ignore la classification des documents ; les
  tâches processing ne sont pas gérées comme dans le nouveau worker. Même si
  les colonnes additives ne cassent pas les requêtes existantes, confidentialité,
  reprises de courriels et sémantique applicative restent à valider.
- Aucun down-migration automatique ni suppression des colonnes 035–039. La
  suppression manuelle des marqueurs ne remettrait pas le schéma en arrière.

Les opérations de ce plan nécessitent une autorisation ultérieure. Ce rapport
ne modifie ni les scripts de déploiement ni la configuration de production.
