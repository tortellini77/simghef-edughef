# Portail formateurs : PostgreSQL local isolé

Cette configuration sert uniquement au développement local. Elle démarre uniquement PostgreSQL, publie le port sur `127.0.0.1` et utilise un volume dédié. Elle ne rejoint pas le réseau `simghef_default`, ne démarre pas SMTP et ne lance pas l'API ni un worker.

## Démarrer PostgreSQL

Depuis la racine du dépôt :

```bash
docker compose -f ops/docker/docker-compose.trainer-portal-local.yml up -d
```

URL dédiée à cette base locale :

```text
postgresql://trainer_portal_dev:trainer_portal_dev_local_only@127.0.0.1:5433/trainer_portal_dev
```

Avant tout démarrage de l'API, appliquer manuellement les migrations à une base vierge dans cet ordre exact : `001_training_catalog.sql` à `028_mail_job_kinds_and_questionnaire_mail_defaults.sql`, puis `029_qualiopi_evidence_items.sql`, `029_training_program_site_variant.sql`, `030_fix_site_variant_backfill.sql`, `030_qualiopi_evidence_stale_flag.sql`, et `031_qualiopi_audit_campaigns.sql` à `033_rename_soirees_to_conferences.sql`. Sauter `034_trainer_accounts_and_assignments.sql`; appliquer ensuite `035_training_sessions_meal_included.sql`, `036_outbound_mail_jobs_idempotency_and_retry.sql`, puis `037_repair_trainer_accounts_and_assignments.sql`.

Exemple d'application d'une migration, à répéter manuellement dans cet ordre :

```bash
psql 'postgresql://trainer_portal_dev:trainer_portal_dev_local_only@127.0.0.1:5433/trainer_portal_dev' -v ON_ERROR_STOP=1 -f server/db/migrations/001_training_catalog.sql
```

Ne pas utiliser cette URL ni ces commandes contre une base distante. Le seed métier n'est pas exécuté dans cette étape.

## Démarrer l'API

Dans un terminal, depuis la racine :

```bash
DATABASE_URL='postgresql://trainer_portal_dev:trainer_portal_dev_local_only@127.0.0.1:5433/trainer_portal_dev' \
APP_TIMEZONE=Europe/Paris \
SMTP_HOST= SMTP_PORT= SMTP_SECURE= SMTP_USER= SMTP_PASS= SMTP_FROM_EMAIL= SMTP_FROM_NAME= SMTP_REQUIRE_TLS= SMTP_TLS_REJECT_UNAUTHORIZED= \
npm --prefix server/api start
```

L'API utilise le port `3000` par défaut. Les variables SMTP sont explicitement vides pour que des valeurs héritées du shell ou d'un fichier `.env` ne démarrent pas de transport réel.

## Démarrer Vite

Dans un autre terminal, depuis la racine :

```bash
npm run dev
```

Vite transmet `/api/...` à `http://127.0.0.1:3000` et retire le préfixe `/api`, comme le reverse proxy Nginx de l'image frontend. Pour une API locale sur une autre adresse :

```bash
VITE_API_PROXY_TARGET=http://127.0.0.1:3001 npm run dev
```

Ce proxy est configuré dans le serveur de développement Vite uniquement; il ne change pas le build ni la configuration de production.

## Arrêter ou supprimer la base locale

Arrêter PostgreSQL en conservant les données :

```bash
docker compose -f ops/docker/docker-compose.trainer-portal-local.yml down
```

Supprimer aussi le volume et toutes les données locales jetables :

```bash
docker compose -f ops/docker/docker-compose.trainer-portal-local.yml down -v
```