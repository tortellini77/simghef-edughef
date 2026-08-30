# SIMGHEF server source

This folder is the clean source for the self-hosted backend.

Current backend scope:

- Node/Express API
- PostgreSQL connection
- Training catalog tables
- Read-only formation endpoints
- Registration tables and API actions
- Server-side user account creation and login

Important: migrations are applied manually for now. This avoids accidental database changes while the server is still being built.

## Current multisite runtime

- `https://simghef.tortellini.ovh`
- `https://edughef.tortellini.ovh`
- `https://edughef.conferences.tortellini.ovh`

## Useful endpoints

- `GET /api/health`
- `GET /api/db-health`
- `GET /api/formations`
- `GET /api/formations/:slug`
- `GET /api/registrations`
- `POST /api/registrations`
- `PATCH /api/registrations/:id/confirm`
- `PATCH /api/registrations/:id/cancellation-request`
- `DELETE /api/registrations/:id`
- `POST /api/users`
- `POST /api/auth/login`

## Apply the first migration on the VM

From the VM, after copying this `server` folder into `/srv/simghef/server`:

```bash
cd /srv/simghef
docker exec -i simghef-postgres psql -U simghef -d simghef < server/db/migrations/001_training_catalog.sql
docker exec -i simghef-postgres psql -U simghef -d simghef < server/db/migrations/002_registrations.sql
docker exec -i simghef-postgres psql -U simghef -d simghef < server/db/migrations/003_user_accounts.sql
```

## Apply the conferences rename migration

When moving the former `soirees` variant to the new internal identifier `conferences`, apply:

```bash
cd /srv/simghef-multisite
docker exec -i simghef-postgres psql -U simghef -d simghef < server/db/migrations/033_rename_soirees_to_conferences.sql
```

## Deploy the API source on the VM

Copy `server/api` into `/srv/simghef/api`, then rebuild:

```bash
cd /srv/simghef
docker compose up -d --build api
docker restart simghef-web
```

## Quick checks

```bash
curl http://localhost/api/health
curl http://localhost/api/db-health
curl http://localhost/api/formations
curl http://localhost/api/registrations
```

## SMTP réel

L'API sait maintenant traiter la file `outbound_mail_jobs` et envoyer les mails réellement si le SMTP est configuré.

Variables à renseigner sur le miniPC pour le conteneur `api` :

- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_SECURE`
- `SMTP_USER`
- `SMTP_PASS`
- `SMTP_FROM_EMAIL`
- `SMTP_FROM_NAME`
- `SMTP_REQUIRE_TLS`
- `SMTP_TLS_REJECT_UNAUTHORIZED`
- `MAIL_JOB_PROCESS_INTERVAL_MS`
- `MAIL_JOB_BATCH_SIZE`
- `APP_TIMEZONE`
- `APP_PUBLIC_BASE_URL`
- `CORS_ALLOWED_ORIGINS`

Pour un déploiement multi-sites, il faut autoriser explicitement toutes les origines publiques qui appellent l’API. Exemple :

```env
APP_PUBLIC_BASE_URL=https://simghef.tortellini.ovh
CORS_ALLOWED_ORIGINS=https://simghef.tortellini.ovh,https://edughef.tortellini.ovh,https://edughef.conferences.tortellini.ovh
```

Un exemple minimal est fourni dans :

- `server/api/.env.smtp.example`

Une fois le SMTP branché, l'endpoint `GET /api/health` renvoie aussi l'état :

- `smtp: configured`
- ou `smtp: not_configured`

Si `APP_PUBLIC_BASE_URL` est renseignée, le mail de réinitialisation du mot de passe contient aussi un lien direct vers :

- `/compte?mode=reset&token=...`

La page `Mon compte` s'ouvrira alors directement sur le bon formulaire avec le code prérempli.
