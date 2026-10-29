# OPS-RESTORE-1 — protocole manuel, non exécuté sur la VM

> Document préparatoire conservé pour historique. La reprise exécutée et ses
> résultats sont décrits dans [OPS-RESTORE-1-RAPPORT.md](OPS-RESTORE-1-RAPPORT.md).
> Les mentions « non exécuté » ci-dessous décrivent l'état avant cette reprise.

Référence locale inspectée : `5b23d72a74b3a4ac08552df99145d51eaf79919e`.
Ce document ne constitue pas une preuve de restauration. Aucune commande du
script de déploiement ne doit être exécutée : il modifie la production.

## 1. Transférer uniquement les fichiers de test

Dans un Terminal Mac, depuis le dépôt local :

```bash
git rev-parse HEAD
git diff --exit-code HEAD -- server/db/migrations scripts/multisite-migration-lib.sh scripts/deploy-multisite-postgres.test.sh
ssh simghef@192.168.0.136 'umask 077; mktemp -d /tmp/simghef-restore-input.XXXXXXXX'
```

Noter le chemin renvoyé. Dans les commandes suivantes, remplacer
`CHEMIN_TEMPORAIRE` par ce chemin exact, sans réutiliser un répertoire existant.
Le mot de passe est saisi uniquement aux invites SSH/SCP.

```bash
tar -czf /tmp/simghef-restore-input.tgz \
  server/db/migrations scripts/multisite-migration-lib.sh \
  scripts/deploy-multisite-postgres.test.sh
shasum -a 256 /tmp/simghef-restore-input.tgz
scp /tmp/simghef-restore-input.tgz simghef@192.168.0.136:CHEMIN_TEMPORAIRE/input.tgz
ssh simghef@192.168.0.136
```

## 2. Préconditions sur la VM

Ouvrir un shell Bash dédié. Les variables ci-dessous ne contiennent aucun secret.

```bash
bash
set -euo pipefail
umask 077
work=CHEMIN_TEMPORAIRE
backup=/srv/simghef/backups/simghef-postgres-2026-10-29_02-00-01.sql.gz
cd "$work"
sha256sum input.tgz
# Comparer à l'empreinte du Mac avant de continuer.
tar -xzf input.tgz
gzip -t "$backup"
printf '%s  %s\n' \
  8a776b4a08f7b3dc3fedae41bda83b93698f1820dbf275231ec8769ef3ae1914 \
  "$backup" | sha256sum -c -
df -h /var/lib/docker "$work" "$backup"
free -m
gzip -dc "$backup" | wc -c
docker image inspect postgres:16.13 --format '{{.Id}}'
find server/db/migrations -maxdepth 1 -name '03[3-9]_*.sql' -print | sort
```

Attendre sept fichiers SQL, 033 à 039. Si l'image exacte manque, arrêter :
aucun téléchargement automatique n'est prévu ici. Vérifier manuellement une
marge de disque pour données, WAL, index et journaux et une marge mémoire pour
la production. La taille SQL décompressée ne permet pas seule de dimensionner
le stockage. Ne pas poursuivre si cette marge est incertaine.

## 3. Créer et restaurer uniquement le conteneur isolé

Le volume neuf et le conteneur portent le même identifiant aléatoire. Conserver
leurs noms pour le nettoyage. Le réseau `none` interdit tout accès réseau,
y compris depuis les API. Aucun port ni volume de production n'est partagé.
L'authentification trust est limitée à cet environnement sans réseau.

```bash
trial=simghef-test-restore-$(date -u +%Y%m%dT%H%M%SZ)-$$
volume=$trial-data
! docker container inspect "$trial" >/dev/null 2>&1
! docker volume inspect "$volume" >/dev/null 2>&1
docker volume create --label purpose=OPS-RESTORE-1 "$volume"
docker run -d --name "$trial" --label purpose=OPS-RESTORE-1 \
  --network none --restart no --memory 1g --cpus 1 \
  -e POSTGRES_USER=simghef -e POSTGRES_DB=simghef \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  --mount "type=volume,source=$volume,target=/var/lib/postgresql/data" \
  postgres:16.13
ready=no
for attempt in $(seq 1 60); do
  if docker exec "$trial" pg_isready -U simghef -d simghef >/dev/null; then
    ready=yes; break
  fi
  sleep 1
done
test "$ready" = yes
docker inspect --format '{{.HostConfig.NetworkMode}} {{json .HostConfig.PortBindings}} {{json .Mounts}}' "$trial"
docker exec "$trial" psql -X -At -U simghef -d simghef -c 'select version()'
if gzip -dc "$backup" | docker exec -i "$trial" \
  psql -X -q -v ON_ERROR_STOP=1 -U simghef -d simghef \
  >restore.private.log 2>&1; then
  echo 'Restauration SQL : code 0'
else
  echo 'ÉCHEC RESTAURATION — arrêter ; journal privé, ne pas partager brut'
  exit 1
fi
```

Ne jamais afficher le journal brut : une erreur SQL peut contenir une valeur
personnelle. Une erreur de propriétaire/rôle, extension ou base cible est un
échec à diagnostiquer ; ne pas filtrer le dump ni ignorer les erreurs.

## 4. Examiner les métadonnées et les agrégats

```bash
pg() { docker exec -i "$trial" psql -X -v ON_ERROR_STOP=1 -U simghef -d simghef "$@"; }
pg > restored-metadata.txt <<'SQL'
SELECT filename, applied_at FROM public.schema_migrations ORDER BY filename;
SELECT count(*) AS tables FROM pg_tables WHERE schemaname='public';
SELECT count(*) AS sequences FROM pg_sequences WHERE schemaname='public';
SELECT conrelid::regclass, conname, pg_get_constraintdef(oid), convalidated
FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1,2;
SELECT indrelid::regclass, indexrelid::regclass, indisvalid, indisready
FROM pg_index WHERE indrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace)
ORDER BY 1,2;
SELECT format('SELECT %L AS table_name, count(*) AS rows FROM %I.%I;',
              tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SELECT site_variant, count(*) FROM training_programs GROUP BY site_variant;
SQL
```

Ce fichier ne contient que métadonnées et comptages. Relever toute contrainte
non validée ou index invalide. Les comptages doivent être comparés à une source
attendue pour conclure à la complétude ; le seul succès de psql ne suffit pas.

## 5. Porte obligatoire : réconciliation historique

**Arrêter avant toute migration si l'état n'est pas établi.**

- 033 : vérifier la contrainte `training_programs_site_variant_check` et
  l'absence de lignes `site_variant='soirees'`. Le script de déploiement ne joue
  pas 033 : il la marque seulement si son effet est observé. Si cet effet est
  absent, la procédure documentée ne couvre pas cet état : diagnostic requis.
- 034 : ne pas exécuter son SQL. Il réintroduit une ancienne contrainte de
  courriels incompatible avec des types introduits par 028. Le déploiement
  marque néanmoins 034 sans vérification. Ce marquage signifie « remplacée par
  037 », pas « SQL 034 exécuté ». Ne pas insérer ce marqueur comme preuve
  d'application. Vérifier `account_role`, ses contraintes, les deux tables de
  formateurs, leurs clés/index et le trigger selon le SQL exact 037.
- Si des effets 035–039 existent sans marqueur, ou si le registre contient un
  trou, arrêter sans réconciliation automatique.

L'état annoncé « registre 001–032 » ne prouve pas l'état réel de 033/034.
Collecter les résultats de cette porte avant d'accepter un registre final.

## 6. Commandes de simulation, après validation de la porte historique

La boucle suivante n'insère aucun marqueur 033/034. Elle teste les SQL exacts
035–039, chacun dans une transaction avec son marqueur. Ne la lancer qu'après
avoir documenté la réconciliation historique et confirmé l'absence de leurs
effets et marqueurs. Elle ne remplace pas le script de déploiement réel.

```bash
for pass in 1 2; do
  for file in server/db/migrations/03[5-9]_*.sql; do
    name=$(basename "$file")
    present=$(pg -At -c "SELECT count(*) FROM schema_migrations WHERE filename='$name'")
    if [ "$present" = 1 ]; then
      echo "SKIP $name"
      continue
    fi
    if {
      printf 'BEGIN;\n'
      cat "$file"
      printf "\nINSERT INTO schema_migrations(filename) VALUES ('%s');\nCOMMIT;\n" "$name"
    } | pg -q >"$name.private.log" 2>&1; then
      echo "OK $name"
    else
      echo "ÉCHEC $name — arrêt, journal privé"
      exit 1
    fi
  done
done
pg -c 'SELECT filename, applied_at FROM schema_migrations ORDER BY filename' > final-ledger.txt
```

Le second passage doit produire uniquement des SKIP ; le SQL brut 039 n'est pas
idempotent (ajout de contraintes nommées). Refaire les métadonnées et comptages
de la section 4 dans un autre fichier. Vérifier les définitions exactes des
colonnes, contraintes, index et triggers contre les sept SQL. Vérifier aussi
les valeurs initiales : `meal_included`, les trois colonnes 039 et les dates de
traitement restent NULL sur les lignes historiques, `attempt_count` vaut 0,
`account_role` vaut participant si la colonne vient d'être créée. Aucun nouveau
lien formateur ne doit apparaître.

Les comptages inchangés ne prouvent pas l'absence de modification des valeurs
métier : une comparaison confidentielle des anciennes colonnes, avant/après,
reste nécessaire avant de déclarer ce point validé. Ne publier que les nombres
de différences, jamais les lignes ni les hashes de mots de passe.

Les tests existants peuvent ensuite être exécutés dans **ce même conteneur
isolé**, sur leurs propres bases synthétiques. Ils ne touchent pas la base
restaurée `simghef` :

```bash
ALLOW_EPHEMERAL_POSTGRES_TESTS=yes POSTGRES_TEST_CONTAINER="$trial" \
  POSTGRES_TEST_USER=simghef bash scripts/deploy-multisite-postgres.test.sh \
  >integration.private.log 2>&1
echo 'Tests PostgreSQL : code 0'
```

## 7. Collecte et nettoyage ciblé

Conserver les métadonnées, comptages, registre final et codes de retour avant
suppression. Ne pas diffuser les journaux privés. Si un test échoue, le résultat
est NO-GO, même si une étape ultérieure semble fonctionner.

Dans le shell où les variables ont été définies, contrôler les deux noms et
leurs labels avant de supprimer uniquement ces ressources :

```bash
test "$(docker inspect --format '{{index .Config.Labels "purpose"}}' "$trial")" = OPS-RESTORE-1
test "$(docker volume inspect --format '{{index .Labels "purpose"}}' "$volume")" = OPS-RESTORE-1
docker rm -f "$trial"
docker volume rm "$volume"
```

La sauvegarde existante n'est jamais supprimée ni modifiée. Le répertoire
d'entrée/résultats reste conservé ; il contient des journaux potentiellement
sensibles, avec permissions privées. Aucun nettoyage global n'est autorisé.

## État établi depuis Codex

- Tests shell de sécurité des migrations : réussis.
- PostgreSQL local : daemon Docker indisponible.
- SSH VM non interactif : refusé ; agent sans identité.
- Empreinte de sauvegarde et PostgreSQL production : informations fournies par
  l'utilisateur, non revérifiées depuis Codex.
- Restauration, intégrité logique, migrations et registre final : non exécutés.
- Ressources temporaires VM créées/supprimées par Codex : aucune.
- Décision future migration production : **NO-GO en attente des preuves**.
