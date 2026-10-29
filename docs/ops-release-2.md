# OPS-RELEASE-2 — validation finale avant push, 29 octobre 2026

Périmètre : correction locale des alertes npm de l'API, vérifications VM en
lecture seule et décision de release. Aucun push, déploiement, migration,
redémarrage, changement de secrets ou écriture en base de production.
Aucun audit général frontend, ni restauration, ni test de migration déjà validé
n'a été relancé.

## 1. Bilan des cinq paquets signalés

Il s'agissait de **cinq paquets vulnérables regroupant plusieurs avis**, pas de
cinq avis individuels. npm audit --omit=dev a été limité à server/api.

| Paquet | Version locale initiale → corrigée | Sévérité npm initiale | Dépendance | Présent dans les images de production |
|---|---|---|---|---|
| body-parser | 1.20.5 → 1.20.9 | Élevée | Transitive, Express 4.22.2 | Oui : historique 1.20.5, multisite 1.20.6 |
| ip-address | 10.2.0 → 10.7.5 | Élevée | Transitive, express-rate-limit 8.5.2 | Oui : historique 10.2.0, multisite 10.7.0 |
| nodemailer | 6.10.1 → 10.3.1 | Élevée | Directe | Oui : 6.10.1 dans les deux API |
| proxy-addr | 2.0.7 → 2.0.8 | Critique | Transitive, Express | Oui : 2.0.7 dans les deux API |
| qs | 6.15.2 → 6.17.1 | Modérée | Transitive, Express et body-parser | Oui : historique 6.15.2, multisite 6.15.3 |

Versions VM obtenues directement des package.json embarqués, sans audit distant
ni modification de conteneur. La sévérité du tableau qualifie la version locale
initiale ; les versions multisites différentes n'ont pas toutes exactement les
mêmes avis applicables.

### body-parser

L'API utilise express.json avec une limite valide de 25mb et inflation activée
par défaut, avant routage. Une requête JSON compressée avec octets résiduels
constitue un chemin de déni de service plausible sans authentification.
L'avis sur une limite invalide n'est en revanche pas établi pour cette limite
valide. Correctif disponible et appliqué en 1.20.9, dans la contrainte Express
~1.20.5 : pas de migration Express 5. Une régression locale vérifie qu'un JSON
GZIP avec octets résiduels n'empêche pas le serveur de répondre ensuite.

Source : [avis mainteneur GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828).

### proxy-addr

L'avis critique concerne des sous-réseaux de confiance IPv6 particuliers
interprétés trop largement. Le code utilise trust proxy=true, pas le sous-réseau
spécifique de cet avis : **l'exploitation de ce défaut précis n'est pas
démontrée dans cette configuration**. Correctif 2.0.8 appliqué, compatible avec
la contrainte ~2.0.7 ; test d'un sous-réseau IPv4-mapped refusant une IP extérieure.

Indépendamment du paquet, trust proxy=true exige une chaîne qui nettoie les
en-têtes transférés. Les Nginx multisites concatènent X-Forwarded-For ; le
nettoyage du proxy externe n'est pas vérifié. La mise à jour du paquet ne
corrige pas cette incertitude de configuration. Aucun choix de proxy/subnet
n'a été inventé pour modifier silencieusement la confiance.

Sources : [avis GHSA-jqcg-44mw-7w3h](https://github.com/advisories/GHSA-jqcg-44mw-7w3h),
[documentation Express](https://expressjs.com/en/guide/behind-proxies/).

### ip-address

Les avis portent sur classifications d'adresses, contournements de contrôles
SSRF/subnets et coûts de parsing IPv6. Le paquet est utilisé par le limiteur
d'authentification, via l'adresse req.ip. Aucun contrôle SSRF applicatif fondé
sur ses classificateurs n'a été identifié : on ne peut pas conclure à une SSRF
de SIMGHEF à partir du seul avis. La provenance des adresses dépend de la chaîne
proxy. L'atteignabilité des charges IPv6 longues est également contrainte par
le transport HTTP ; aucune attaque n'a été exécutée sur la VM.
10.7.5 corrige les plages signalées et respecte ^10.2.0. Les refus d'adresses
ambiguës et classifications plus strictes peuvent changer des clés de limiteur.

Sources : [avis octets IPv4](https://github.com/advisories/GHSA-mwp4-54f8-5fhr),
[avis parsing IPv6](https://github.com/advisories/GHSA-rxp7-6hxx-x8q5).
La liste complète des avis retournés figure dans le relevé initial joint.

### qs

Express utilise ce parseur pour les paramètres structurés. Les avis incluent
des options de tableaux, isBuffer et stringify avec arrayFormat=comma.
Aucun appel applicatif à cette dernière option ni passage démontré de l'objet
hostile requis n'a été trouvé : l'exploitation de tous ces avis n'est pas
établie. La mise à jour reste justifiée par sa présence dans le chemin HTTP.

6.17.1 retenu ; override explicite nécessaire car Express reste en ~6.15.1.
Pas de changement majeur de qs ou Express ; risque de différences dans les
paramètres malformés/complexes. Une régression vérifie la sérialisation du cas
non-callable toString. Le patch transitif side-channel 1.1.0 → 1.1.1 est requis
par cette mise à jour et constitue le sixième paquet changé par npm.

Source : [avis GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw).

### nodemailer

Le worker passe un destinataire structuré, un replyTo, du texte et des pièces
jointes Buffer. Les adresses issues des comptes/formulaires rendent les erreurs
de parsing et le déni de service plausibles ; l'envoi vers un mauvais domaine
est un risque dépendant de l'entrée et de sa validation. Les options raw,
jsonTransport, OAuth2, envelope.size, List-* et DKIM ne sont pas activées dans
le chemin d'envoi inspecté : ne pas présenter tous leurs avis comme exploitables.

Les premières versions 7 corrigent certains avis anciens, mais l'audit actuel
en signale au-delà : une mise à jour limitée à 6.x ne suffit pas. 10.3.1 est
explicitement épinglée. Le passage majeur impose Node >=20, satisfait par
Node 22 dans l'image ; évolution ESM/CommonJS et validation des adresses à
prendre en compte. Aucun audit fix --force utilisé.

Compatibilité vérifiée : vraie composition MIME, destinataire structuré,
Reply-To, pièce jointe Buffer, authentification et transaction SMTP vers un
serveur loopback synthétique. Aucun message envoyé au SMTP réel ; STARTTLS,
certificats et délivrabilité de production restent à vérifier lors de
l'acceptation autorisée.

Sources : [ruptures de Nodemailer 10](https://github.com/nodemailer/nodemailer/releases/tag/v10.0.0),
[version retenue 10.3.1](https://github.com/nodemailer/nodemailer/releases/tag/v10.3.1).
Les URLs des avis effectivement retournés par npm sont conservées dans le relevé.

### Résultat après correction

npm audit --prefix server/api --omit=dev : **0 vulnérabilité connue retournée**.
Ce résultat est limité à cet arbre npm et à la base d'avis consultée ; ce n'est
pas une certification de sécurité de l'application, de l'OS ou de l'image.

- [Relevé initial](ops-access/OPS-RELEASE-2-audit-before.json).
- [Résultat après correction](ops-access/OPS-RELEASE-2-audit-after.json).
- Commit de correctifs : e8734b2.

## 2. Tests effectivement exécutés

- Suite serveur finale : **89 tests, 89 réussis** (84 existants + 5 nouveaux).
- Nouveaux tests : trois régressions de dépendances et deux tests réels de
  compatibilité MIME/SMTP, uniquement avec données synthétiques locales.
- Images API amd64 et arm64 reconstruites avec npm ci ; leurs deux smoke tests
  passent : démarrage, health, worker désactivé, fichiers nécessaires présents,
  tests/dotenv absents, configuration invalide refusée.
- Versions corrigées vérifiées dans l'image amd64.
- Aucun conteneur de smoke test restant ; aucun volume persistant créé.
- TypeScript, lint, builds frontend et 13 tests opérationnels d'OPS-RELEASE-1
  non relancés : leurs sources et scripts n'ont pas changé.
- Aucun nouvel essai de restauration ou de migration sur copie restaurée.

Images locales conservées :
- amd64 : sha256:c0ed2ec996337deb52e5878368b762be62ec969a23edb0931bd6651a6e91b5ed.
- arm64 : sha256:6b3282635c1e12ccf0d79bc7356e45cf204bbc60828293afab5f1afd45721084.

## 3. VM : constat actuel, lecture seule

Sept conteneurs toujours actifs, avec les mêmes dates de démarrage du
11 septembre. Deux API sur la base commune simghef ; aucune publication du
port API 3000. PostgreSQL publié sur 127.0.0.1:5432 seulement.

Les deux API ont SMTP configuré et appellent leur scheduler, mais leur ancien
code ne prend pas en charge MAIL_WORKER_ENABLED et n'a pas de lease processing.
Les qualifier de désactivables par une simple variable serait incorrect.

Le validateur du nouveau code, évalué sans afficher de valeurs, refuse dans
les deux environnements actuels :
- MAIL_WORKER_ENABLED absent/non explicite ;
- SESSION_SECRET, FOLLOW_UP_QUESTIONNAIRE_SECRET et REGISTRATION_APPROVAL_SECRET
  absents, trop courts ou de développement (le test ne distingue pas ces cas) ;
- SESSION_COOKIE_SECURE non conforme ;
- TRAINER_PASSWORD absent ou valeur de démonstration.

NODE_ENV est également absent. L'image future l'impose à production ; les
refus ne seront pas contournés. Aucun fichier .env lu ou modifié.

Routage et persistance confirmés :
- SIMGHEF multisite 8083, EDUGHEF 8081, conférences 8082, ancien frontend 8080,
  publiés sur les interfaces IPv4/IPv6.
- Compose historique /srv/simghef/docker-compose.yml ; API source
  /srv/simghef/api ; frontend bind /srv/simghef/app et configuration Nginx
  /srv/simghef/nginx/default.conf.
- Compose multisite /srv/simghef-multisite/ops/docker/docker-compose.multisite.yml ;
  API /srv/simghef-multisite/server/api.
- PostgreSQL : /srv/simghef/data/postgres.
- Documents multisites : volume docker_generated_documents vers
  /app/generated-documents ; aucune persistance montée dans l'ancienne API.
- Nginx système écoute sur 80 et cible 8080 ; aucun listener 443 sur la VM.
  Les trois domaines publics répondent HTTPS 200, TLS vérifié, IP
  176.132.104.154. Le proxy TLS externe exact reste non inspecté.

Capacité : 57 Go libres ; base simghef de 38 648 855 octets, environ 37 MiB ;
mémoire disponible environ 3 088 Mio. Répertoire de sauvegarde accessible en
écriture. Dernier dump quotidien : 29 octobre à 02h00, 26 644 357 octets.
Capacité largement suffisante pour ce dump à l'instant du contrôle ; aucune
sauvegarde créée. Ce dump n'est pas une sauvegarde préintervention de moins
d'une heure requise par les scripts futurs.

## 4. Automatismes et garanties de release

Crontab utilisateur : uniquement le backup quotidien 02h00 observé. Aucun
timer utilisateur ; huit timers système d'entretien, pas de release identifié.
Les unités/scripts accessibles ne révèlent que les scripts manuels de
déploiement déjà connus ; aucun git pull/watchtower/récepteur webhook identifié.
La crontab root reste inaccessible : sudo non interactif refusé.
Les intégrations extérieures restent partiellement inconnues.

Scripts de release inchangés et relus :
- default --plan hors ligne ;
- --prepare construit et valide avant tout arrêt et toute migration ;
- activate distinct exige ALLOW_RELEASE_EXECUTION et accord de maintenance ;
- arrêt et contrôle des deux API avant migration ;
- premier démarrage avec worker=false ;
- accept distinct exige l'accord fonctionnel et vérifie l'ancienne API arrêtée ;
- le contrôle bloque tout worker ancien/inconnu observé, puis exige un seul
  worker nouveau actif sur la base ;
- aucune restauration automatique ; échec après arrêt garde les API quiescentes.

Ces contrôles n'interdisent pas à un administrateur ou une tâche extérieure de
relancer ensuite une ancienne API : **garantie absolue de non-coexistence non
établie tant que les automatismes extérieurs ne sont pas maîtrisés**.

La procédure de reprise conserve l'interdiction d'un retour applicatif seul
supposé sûr après 039 : ancien code ignorant la classification des documents,
leases de courriels incompatibles et effets externes SMTP non annulables.
Le plan détaillé reste dans [OPS-RELEASE-1](ops-release-1.md).

## 5. GitHub et décisions

Branche main distante lue avec git ls-remote :
7418e88a348bb0eeee1441cc1e20a5aa54e5e302, identique à origin/main local.
À l'entrée : main=931e0617d1ff43e717186ac74d36d04a4d6ca498, 19 commits d'avance.
Un commit correctif et un commit documentaire sont ajoutés par cette mission :
21 commits d'avance attendus après clôture, sans retard. SHA final fourni dans
le rapport de conversation ; aucun fetch nécessaire, aucun push effectué.

GitHub authentifié : zéro workflow, webhook, environnement, déploiement et
deploy key observé. Protections/rulesets : 403, fonctionnalité indisponible pour
ce dépôt privé selon GitHub. Aucun déclencheur automatique identifié.

| Décision | Résultat | Conditions restantes |
|---|---|---|
| Push main contrôlé | **NO-GO conservatoire** | Faire confirmer crontab root et intégrations externes ; absence de déclencheur observé n'est pas une preuve globale |
| Préparation du paquet local | **GO** | Dépendances corrigées, tests et images validés |
| Phase prepare sur la VM | **NO-GO actuellement** | Configuration réelle refusée par le validateur ; aucun secret modifié pendant cette mission |
| Activation production | **NO-GO** | Configuration, automatisations/proxy, drainage des anciens workers, sauvegarde récente et paquet de reprise à valider |

Un push sans force est techniquement envisageable après levée du risque
d'automatisation, autorisation explicite et nouvelle comparaison de main
distante au SHA attendu. Il ne doit pas être confondu avec une autorisation
d'activer la production.
