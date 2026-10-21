# Runbook de validation préproduction

## Périmètre et interdits

Ce protocole se déroule uniquement sur une base PostgreSQL dédiée, jetable et
identifiée comme non production. Ne jamais utiliser une URL, un conteneur ou
des identifiants dont l'origine n'est pas explicitement vérifiée. Désactiver
le SMTP réel (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` et `SMTP_FROM_EMAIL`
vides) pendant les tests.

Avant toute opération, relever la branche, le SHA, la cible PostgreSQL, le
nom de base et l'état de `schema_migrations`. Réaliser une sauvegarde testée
de la base de préproduction avant toute migration. Une restauration doit être
essayée sur une autre base jetable avant de considérer le runbook valide.

## Configuration production obligatoire

Le processus API refuse désormais de démarrer avec `NODE_ENV=production` si
l'une des valeurs suivantes est absente ou non conforme :

- `DATABASE_URL` ;
- `SESSION_SECRET` ;
- `FOLLOW_UP_QUESTIONNAIRE_SECRET` ;
- `REGISTRATION_APPROVAL_SECRET` ;
- `APP_PUBLIC_BASE_URL` en HTTPS ;
- `CORS_ALLOWED_ORIGINS` ;
- `SESSION_COOKIE_SECURE=true` ;
- `TRAINER_PASSWORD` non vide et différent de la valeur de développement.

Les secrets doivent être distincts, aléatoires, avoir au moins 32 caractères
et être fournis par le gestionnaire de secrets de l'environnement. Ils ne
doivent ni figurer dans Git ni dans les journaux de déploiement.

## Comptes historiques et ressources téléversées

Avant toute mise en préproduction, faire inventorier et faire renouveler les
mots de passe des comptes back-office historiques. La migration initiale et
le mécanisme de réparation des comptes contiennent des identifiants de
démonstration : ils ne constituent pas un moyen acceptable de provisionner
un environnement exposé. Vérifier qu'aucun hash correspondant à ces mots de
passe n'est encore utilisable, créer au besoin des comptes nominatifs avec
des secrets fournis hors Git, puis consigner qui a effectué la rotation.

La réparation automatique ne recrée plus un compte système absent avec un mot
de passe de démonstration en production. Si une recréation est réellement
nécessaire, fournir temporairement `ADMIN_BOOTSTRAP_PASSWORD` ou
`SECRETARY_BOOTSTRAP_PASSWORD`, distinct, aléatoire et long d'au moins 32
caractères ; retirer ensuite cette variable du déploiement.

La route de lecture des ressources téléversées doit aussi être auditée avec
un inventaire réel : certaines images sont volontairement publiques pour les
pages publiques, alors que les pièces pédagogiques et administratives ne
doivent pas être accessibles par simple connaissance de leur identifiant.
Ne pas rendre globalement la route privée sans classification préalable des
ressources, car cela casserait les images publiques. Définir et tester une
politique par ressource avant l'exposition préproduction.

## Migration PostgreSQL isolée

Le dépôt fournit `scripts/validate-isolated-postgres-migrations.sh`. Il refuse
de s'exécuter sans `ALLOW_EPHEMERAL_POSTGRES_TESTS=yes`, sans une URL
localhost, ou si le nom de la base ne commence pas par `simghef_preprod_` ou
`simghef_test_`. Exemple, uniquement après création explicite d'une base
jetable :

```bash
TEST_DATABASE_URL='postgresql://…@127.0.0.1:5432/simghef_preprod_validation' \
ALLOW_EPHEMERAL_POSTGRES_TESTS=yes \
scripts/validate-isolated-postgres-migrations.sh
```

Le script applique et enregistre 035 à 038. Il ne crée pas de base et ne
remplace pas les assertions fonctionnelles détaillées ci-dessous.

1. Créer une base PostgreSQL vide dédiée et appliquer le schéma/migrations
   selon la stratégie de l'environnement, avec `psql -v ON_ERROR_STOP=1`.
2. Vérifier que les doublons de préfixes `029` et `030` sont identifiés par
   leur nom complet de fichier, jamais seulement par leur numéro.
3. Vérifier `schema_migrations` après chaque migration : un fichier ne doit
   être enregistré qu'après succès de son exécution.
4. Tester 035 : `training_sessions.meal_included` accepte `true`, `false` et
   `NULL`; une ligne historique créée avant la colonne reste `NULL`.
5. Tester 036 : index unique partiel d'idempotence, colonnes de retry et
   contraintes `job_kind` attendues.
6. Tester 037 : rôle `trainer`, tables d'affectation et feedback.
7. Tester 038 : `processing_started_at`, statut `processing` et index de
   bail. Vérifier qu'aucune migration n'est réappliquée lors d'une seconde
   exécution via `schema_migrations`.

Les scripts actuels utilisent `ON_ERROR_STOP=1` et marquent les migrations
après succès, mais chaque fichier doit être considéré comme potentiellement
partiel tant qu'il n'encapsule pas lui-même ses instructions dans une
transaction. En cas d'échec, arrêter, restaurer la base préproduction depuis
la sauvegarde connue, corriger le problème et repartir d'une base propre.

## Tests QP-1 sur PostgreSQL réel

Dans une transaction dédiée et réversible, utiliser les routes/services réels
de programme et non un client SQL simulé :

1. Créer un programme avec les trois modes de questionnaire (`url`, importé,
   généré), avec `isActive: false`, `isActive: true`, audiences renseignées et
   tableau d'audiences vide.
2. Relire le programme via le parcours applicatif et comparer le JSONB
   `questionnaire_overrides` : `false`, `true`, `[]` et les audiences doivent
   être conservés exactement.
3. Modifier le programme sans toucher aux overrides, sauvegarder puis relire.
4. Insérer un programme historique sans ces propriétés et vérifier les
   comportements historiques : actif par défaut, absence de ciblage explicite.
5. Vérifier que le parcours Jour J n'ajoute pas une étape pour une
   configuration désactivée et que la génération reçoit les audiences
   persistées.
6. Provoquer une erreur SQL après le début de l'enregistrement programme /
   sessions, puis vérifier le rollback complet.
7. Terminer par `ROLLBACK` ou détruire la base jetable.

## File d'e-mails

Sur la base isolée et avec SMTP désactivé ou un faux transport :

1. Vérifier deux insertions avec la même `idempotency_key` : un seul job.
2. Vérifier deux jobs sans clé : deux lignes distinctes.
3. Ouvrir deux connexions PostgreSQL et revendiquer simultanément un job : une
   seule ligne doit passer à `processing` grâce à `FOR UPDATE SKIP LOCKED`.
4. Tester les trois tentatives et délais configurés, puis l'état `failed`.
5. Tester un bail `processing` expiré : retour contrôlé à `queued`.

La réservation élimine la concurrence entre workers avant l'envoi. Un crash
après acceptation SMTP mais avant l'écriture de `sent` reste un scénario
at-least-once : la prévention absolue des doublons exige un mécanisme
d'idempotence côté fournisseur SMTP ou destinataire.

## Vérification applicative et proxy

Après déploiement en préproduction seulement :

1. Contrôler HTTPS, `X-Forwarded-Proto`, cookie `Secure; HttpOnly; SameSite=Lax`
   et CORS limité aux origines prévues.
2. Vérifier anonymement que les routes `/admin/*`, mutations de formations,
   journal documentaire, jobs e-mail, listes/décisions d'inscriptions et
   ressources Jour J renvoient 401/403.
3. Vérifier les accès légitimes administrateur, compte Jour J partagé et
   formateur individuel affecté, sans utiliser de données personnelles réelles.
4. Vérifier que le catalogue public ne renvoie pas les identifiants ou e-mails
   des affectations formateurs.
5. Conserver les résultats, le SHA et l'horodatage dans le dossier de recette.

Le compte Jour J partagé est conservé pour compatibilité et dispose encore
d'un accès large aux parcours Jour J. Valider explicitement son périmètre en
préproduction et planifier sa migration vers les comptes formateurs
individuels affectés avant une exposition plus large.

## Retour arrière

Un rollback applicatif n'annule pas une migration déjà appliquée. Avant toute
production, préparer un point de restauration PostgreSQL vérifié, l'image ou
SHA applicatif précédent et une procédure de restauration testée sur une base
jetable. En cas d'échec post-déploiement : arrêter les écritures, restaurer la
base selon le plan validé, remettre l'image précédente, puis rejouer les
contrôles de santé et d'autorisation.

## Go / No-Go préproduction

**Go pour la recette préproduction** seulement si :

- la base est isolée, sauvegardée et sa restauration a été vérifiée ;
- les migrations 035 à 038, le rollback QP-1 et les scénarios de concurrence
  e-mail ont réussi sur PostgreSQL réel ;
- les mots de passe historiques ont été renouvelés et les secrets de runtime
  sont fournis hors Git ;
- la matrice de `preproduction-authorization-matrix.md` a été validée en HTTP
  derrière HTTPS/proxy ;
- les tests navigateur couvrent login, déconnexion, parcours formateur,
  Jour J, inscription et téléchargement des ressources attendues ;
- aucun SMTP réel n'est utilisé pendant la recette, hors campagne explicitement
  autorisée et contrôlée.

**No-Go** si une base partagée est la seule disponible, si les comptes de
démonstration restent utilisables, si une route privée répond anonymement, ou
si les documents historiques ne disposent pas d'une classification validée.
