# Déploiement multisite — migrations et sauvegarde

Le déploiement multisite découvre désormais les fichiers SQL dont le nom complet
est ordonné lexicographiquement, puis applique automatiquement `035` et les
migrations ultérieures. Il enregistre chaque **nom complet** dans
`schema_migrations` uniquement après succès : les doublons historiques de
préfixe `029` et `030` restent donc distincts.

## Compatibilité historique

Les installations multisites existantes ont été créées avant l'introduction de
`schema_migrations`. Le script ne peut pas déduire avec sûreté lesquelles des
migrations `001` à `032` ont été exécutées, et ne les rejoue donc jamais. Il
conserve la réconciliation explicite de `033` (uniquement si son effet est
constaté) et le marquage documenté de `034`, qui ne doit pas être rejouée.

La découverte automatique commence ensuite à `035`, ce qui inclut `039` et tout
nouveau fichier correctement nommé, tel que `040_*.sql`. Une installation vide
doit être initialisée par le protocole dédié, pas par le script multisite de
mise à jour. Avant de reprendre une installation historique dont l'état est
inconnu, établir une réconciliation documentée de son schéma et de
`schema_migrations`; ne pas deviner ni insérer des marqueurs pour `001` à `032`.

Avant toute écriture, le script vérifie également que le registre 035+ ne
contient pas de trou et que les effets connus de 035, 036, 038 et 039 ne sont
pas déjà présents sans enregistrement. Un effet non marqué, un effet partiel
ou un marqueur placé après un trou est bloquant : le script ne réconcilie jamais
ce cas automatiquement. La migration 037 est l'exception documentée : ses
tables peuvent provenir de 034, donc leur présence ne permet pas de conclure si
037 a déjà été exécutée ; l'ordre du registre reste néanmoins contrôlé.

En cas d'échec SQL, `ON_ERROR_STOP=1` et `set -euo pipefail` interrompent le
script avant `docker compose build` et `docker compose up -d`. Un fichier ayant
échoué n'est pas marqué comme appliqué; l'opérateur doit restaurer/corriger la
base puis reprendre depuis un état connu.

## Procédure opérateur de sauvegarde, avant migration

Cette procédure est volontairement documentaire : elle n'est pas exécutée par
le script de déploiement et ne supprime ni ne restaure aucune base.

1. Planifier une fenêtre d'écriture contrôlée et relever le SHA, la liste
   `schema_migrations`, l'espace disponible et le nom exact du conteneur et de
   la base. Conserver ces éléments avec le ticket d'exploitation.
2. Créer un répertoire de sauvegarde avec des permissions restreintes, hors de
   l'arborescence du dépôt. Exporter au format PostgreSQL custom et vérifier le
   code de sortie et la taille du fichier :

   ```bash
   set -euo pipefail
   backup_dir=/var/backups/simghef
   backup_file="$backup_dir/simghef-before-migration-$(date -u +%Y%m%dT%H%M%SZ).dump"
   install -d -m 0700 "$backup_dir"
   docker exec simghef-postgres pg_dump -U simghef -d simghef -Fc > "$backup_file"
   test -s "$backup_file"
   sha256sum "$backup_file" > "$backup_file.sha256"
   pg_restore -l "$backup_file" >/dev/null
   docker exec simghef-postgres psql -v ON_ERROR_STOP=1 -U simghef -d simghef \
     -c 'select filename, applied_at from schema_migrations order by filename'
   ```

3. Avant le déploiement, effectuer une restauration d'essai dans une base
   **nouvelle et jetable**, puis contrôler le contenu avec `pg_restore -l` et
   les migrations enregistrées. Ne jamais utiliser `--clean` ou restaurer sur
   la base active sans une procédure de reprise explicitement validée.
4. Conserver le dump, son empreinte et le résultat de la restauration jusqu'à
   l'acceptation du déploiement et selon la politique de rétention applicable.

La sauvegarde est un prérequis opérateur : son absence doit interrompre un
déploiement réel même si les contrôles de code ont réussi.
