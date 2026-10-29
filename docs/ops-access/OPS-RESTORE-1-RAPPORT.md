# OPS-RESTORE-1 — rapport du 29 octobre 2026

## Périmètre et source

VM `simghef-vm` / `192.168.0.136`, identité SSH `simghef`, hostname `simghef`.
Connexion non interactive par clé réussie. Aucune clé privée consultée.

SQL locaux : commit `5b23d72a74b3a4ac08552df99145d51eaf79919e`.
Les 41 fichiers SQL transférés ont été vérifiés par SHA-256 contre le dépôt
local. Aucun script de déploiement ni API n'a été lancé.

Sauvegarde existante, utilisée sans modification :
`/srv/simghef/backups/simghef-postgres-2026-10-29_02-00-01.sql.gz`.

- Taille compressée : 26 644 357 octets ; SQL décompressé : 51 875 561 octets.
- Date fichier : 2026-10-29 02:00:04 +01:00.
- GZIP valide ; SHA-256 revérifié :
  `8a776b4a08f7b3dc3fedae41bda83b93698f1820dbf275231ec8769ef3ae1914`.
- Préconditions : 57 Go disponibles sur le disque ; 3 067 Mio de mémoire
  disponible, swap inutilisé au contrôle initial.

## Isolation et restauration

Image locale épinglée par identifiant :
`sha256:760ea41aae126965bedd587d35a23de37447bb13a6ac4444bef6ff73b8b72234`.
Version vérifiée dans le conteneur d'essai : PostgreSQL 16.13.

- Conteneur : `simghef-test-restore-1-DkOqfPDl`.
- Volume neuf : `simghef-test-restore-1-DkOqfPDl-data`.
- Réseau `none`, aucun port publié, aucun montage de production.
- Limites : 1 CPU, 1 Gio RAM ; aucune politique de redémarrage.
- Restauration par flux GZIP vers psql avec `ON_ERROR_STOP=1` et `pipefail` :
  code de retour 0.

26 tables publiques restaurées, zéro séquence. Aucune contrainte non validée
ni index invalide/non prêt. Aucun enregistrement individuel ni secret affiché.

## Historique et migrations

Le registre restauré comportait 32 lignes (001 à 032). Les effets 033/034
étaient néanmoins présents :

- 033 : contrainte acceptant `simghef`/`conferences`, zéro programme `soirees`.
- 034 : colonne account_role avec défaut participant et contrainte attendue ;
  deux tables formateurs, clés primaires/étrangères, index et trigger vérifiés.
  La contrainte historique des types de courriels était également présente.

Les deux marqueurs ont été ajoutés à la copie après ces vérifications, sans
rejouer 033/034. Il s'agit d'une réconciliation d'effets observés, pas d'une
preuve de l'exécution historique de ces fichiers exacts.

035, 036, 037, 038 et 039 : application SQL réussie, puis enregistrement après
succès avec les fonctions du helper local. 037 répare sans rejouer le SQL 034.
Les neuf nouvelles colonnes et les contraintes/index attendus ont été examinés.

Après migration : zéro contrainte non validée, zéro index invalide/non prêt ;
valeurs initiales attendues vérifiées (NULL et attempt_count=0).
Les empreintes agrégées par table, calculées sur toutes les anciennes colonnes
hors registre, sont identiques avant/après : aucune différence détectée dans
les valeurs ou les multiplicités des lignes historiques.

Quelques comptages conservés : 8 programmes, 16 sessions, 6 comptes utilisateurs,
2 inscriptions, 47 assets, 35 tâches de courriels et 872 événements d'activité.
Ce contrôle est une validation technique de la copie ; il ne constitue pas une
certification métier de l'exhaustivité de la sauvegarde par rapport à la base
vivante.

Deuxième passage du helper : cinq SKIP, schéma et registre (dates incluses)
inchangés. Comparaison des dumps de schéma après exclusion des seuls marqueurs
aléatoires restrict/unrestrict de pg_dump. Le SQL 039 brut n'est pas idempotent :
le registre doit empêcher son rejeu.

Registre final : 39 entrées, dont 033–039 sans trou. Voir
[final-ledger.txt](OPS-RESTORE-1-results/final-ledger.txt).

## Anomalies et limites

- Deux fichiers locaux historiques ne sont pas enregistrés dans la sauvegarde :
  `029_training_program_site_variant.sql` et
  `030_fix_site_variant_backfill.sql`. Les autres fichiers 029/030 sont marqués.
  Aucun marqueur ajouté pour ces deux fichiers ; aucun rejeu ni backfill tenté.
  Leur exécution historique ne peut pas être déduite du seul schéma actuel.
- Une première invocation du harnais SSH a consommé la suite de la liste sur
  stdin après 035. Le registre a été relu ; les callbacks ont ensuite été isolés
  de stdin et les migrations restantes exécutées. Aucun échec SQL constaté.
  Ce problème concernait le harnais d'essai, pas le script de déploiement local.
- L'archive Mac contenait des fichiers AppleDouble `._*.sql` : le test shell
  comptait 82 fichiers au lieu de 41. Ces seuls parasites du répertoire d'essai
  ont été retirés, les empreintes des 41 SQL vérifiées et les tests relancés.
- L'ancien validateur `validate-isolated-postgres-migrations.sh` ne couvre que
  035–038 ; il n'a pas été utilisé comme preuve pour 039.
- Le script de déploiement marque 034 sans les vérifications manuelles réalisées
  ici ; cette réconciliation ne doit pas être supposée valide sur une autre base.

## Tests, nettoyage et décision

Après retrait des fichiers parasites et contrôle des 41 empreintes :

- Tests shell : code 0, tous les scénarios réussis.
- Tests PostgreSQL : code 0 ; six scénarios couvrant application de 039,
  registre 035–038 préexistant, seconde exécution, trou dans le registre,
  effet 039 partiel et erreur SQL volontaire 040. Les refus et l'absence de
  marqueur après échec sont confirmés.
- Zéro base synthétique restante après la suite ; empreintes des anciennes
  colonnes de la base restaurée encore identiques après tous les tests.
- Preuves conservées : [evidence.txt](OPS-RESTORE-1-results/evidence.txt).

Conteneur `simghef-test-restore-1-DkOqfPDl`, volume associé et répertoire
`/tmp/simghef-restore-1.DkOqfPDl` supprimés après collecte. Absence du conteneur,
du volume et du répertoire confirmée. Les journaux privés et la copie des
données ont donc été supprimés avec leurs ressources dédiées.

Contrôle après nettoyage : sept conteneurs de production toujours actifs depuis
six semaines ; registre production toujours à 32 entrées ; empreinte de la
sauvegarde inchangée. Aucun push, déploiement, redémarrage ou changement de
production effectué. Aucune commande de suppression globale utilisée.

**Restauration réussie ; intégrité logique technique validée dans le périmètre
contrôlé ; réconciliation 033/034 et migrations 035–039 réussies.**

**GO technique pour cette chaîne de migration sur cette sauvegarde.** Pour une
future migration réelle : GO conditionnel à une sauvegarde récente validée,
une relecture du schéma et du registre vivants confirmant l'absence de dérive,
une fenêtre d'exploitation avec écritures et traitements applicatifs maîtrisés,
et un plan de retour validé. Les doublons historiques 029/030 doivent rester
documentés ; ne pas les rejouer pour remplir le registre.

Cette validation n'autorise ni l'exécution en production ni un déploiement de
l'API. Les parcours applicatifs et le comportement concurrent en production
n'ont pas été testés ici.
