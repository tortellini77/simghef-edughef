# CLAUDE.md — règles de travail sur simghef-edughef

Monorepo React/Vite + API Express/PostgreSQL qui sert trois sites en production
(SIMGHEF, EduGHEF, Conférences) avec une API et une base **communes**. Le
contexte détaillé est dans [REFERENCE.md](REFERENCE.md) ; la procédure de
release dans [docs/deploiement-final.md](docs/deploiement-final.md).

## Avant de coder

- Partir de `origin/main` à jour (`git fetch` puis `git switch main && git merge --ff-only origin/main`).
  Un clone local a déjà accumulé 58 commits de retard sans que ce soit visible.
- Une évolution suit le modèle Notion « MODÈLE — Demande de modification »
  (DEV — PROJETS / PROJETS / SIMGHEF) : Besoin → Analyse d'impact → Spécification
  → Code → Validation → Git/Déploiement → Documentation. Ne pas passer
  directement du besoin au code si l'API, PostgreSQL, l'authentification, les
  e-mails/PDF ou le socle multisite sont touchés : identifier d'abord quelles
  variantes sont affectées.
- Travailler sur une branche, jamais directement sur `main`. Intégration par PR ;
  la CI (`.github/workflows/verify.yml`) doit être verte.

## Commandes

```bash
npm ci && npm ci --prefix server/api   # Node >= 22.12
npm run verify            # typecheck, lint, tests API, contrôles release, 3 builds
npm run test:server       # tests API seuls (node --test)
npm run test:release      # scripts de release, migrations, garde réseau
npm run test:integration  # exige PostgreSQL jetable, voir ci-dessous
npm run test:browser:fixture  # Playwright + Axe sur API de test
```

`test:integration` utilise uniquement
`postgresql://postgres:audit-local-only@127.0.0.1:55439/simghef_audit` (codé en
dur, ignore `DATABASE_URL`). Pour la lancer localement :

```bash
docker run --rm -d --name simghef-audit-pg -p 127.0.0.1:55439:5432 \
  -e POSTGRES_PASSWORD=audit-local-only -e POSTGRES_DB=simghef_audit postgres:16-alpine
```

Une variante se construit avec `npm run build:simghef|build:edughef|build:conferences`
(`VITE_SITE_VARIANT`). En dev, Vite transmet `/api` à `VITE_API_PROXY_TARGET`
(défaut `http://127.0.0.1:3000`) en retirant le préfixe, comme Nginx en production.

## Économie de contexte

- Ne pas lire : lockfiles, `dist/`, `node_modules/`, `test-results/`,
  `server/api/fonts/`, archives `*.tar.gz`, preuves `docs/ops-access/*.json`.
- Gros fichiers (plus de 2 500 lignes : `src/lib/api.ts`, `AdminQualiopiSection.tsx`,
  `AdminProgramsSection.tsx`, `AdminPage.tsx`, `AdminDocumentsSection.tsx`,
  `questionnaireGenerationService.js`, `serverBusinessService.js`) : chercher
  d'abord avec `grep -n`, puis lire seulement la plage utile.
- Sorties longues (`verify`, tests, builds) : rediriger vers un fichier, puis
  n'afficher que les erreurs (`grep -E 'not ok|error|✘|failed'`).
- Tests ciblés pendant le travail (`node --test server/api/xxx.test.js`,
  `npx playwright test fichier.spec.ts`) ; suite complète seulement avant commit.
- `docs/ops-access/` et `docs/deploiement-final.md` sont longs et historiques :
  n'y aller que pour une opération d'exploitation.

## Règles impératives

**Production.** Ne jamais lancer d'action sur la VM, le NAS ou la base de
production sans autorisation explicite pour cette action précise :
`deploy-multisite-to-vm.sh --prepare`, `release-multisite-remote.sh
prepare|activate|accept`, `ops/release/network-guard*.sh`, scripts de
sauvegarde/reprise, `docker`/`psql`/`ssh` vers `simghef-vm`. Les garde-fous
`ALLOW_RELEASE_EXECUTION`, `RELEASE_MAINTENANCE_APPROVED`,
`RELEASE_FUNCTIONAL_APPROVAL` et `ALLOW_SERVER_RECOVERY_TEST` ne se positionnent
que sur instruction de l'utilisateur. Ne jamais fabriquer, recopier ou rajeunir
une preuve de sauvegarde/restauration.

**Migrations.**
- Toute évolution persistante = nouveau fichier `server/db/migrations/NNN_nom.sql`
  (prochain numéro : vérifier le dernier, actuellement 050). Ne jamais modifier
  une migration existante : elle est déjà appliquée en production.
- Le nom complet identifie une migration (doublons historiques 029 et 030).
- Un revert Git ne restaure pas une base. Documenter compatibilité des données
  existantes et stratégie de reprise ; tester sur base jetable.

**E-mails.** Un seul worker SMTP en production (`MAIL_WORKER_ENABLED`). Tout envoi
passe par la file `outbound_mail_jobs` (idempotence, tentatives, bail) ; jamais
d'envoi direct depuis une route. Ne pas réinitialiser ni rejouer les jobs
`failed`/`sent`.

**Sécurité.**
- Le contrôle d'accès est côté serveur (`routeAuthorization.js`, `adminAccess.js`,
  `adminPermissionPolicy.js`, garde `/admin/*`). Masquer un bouton n'est pas un
  contrôle. Toute route nouvelle : tests d'accès refusé et autorisé.
- Documents : `admin_private` par défaut ; un accès public doit être explicite.
- Aucun secret dans Git, Notion, les logs ou les messages. Les fichiers
  `api.env` réels restent sur la VM ; seuls les `*.example` sont versionnés.
- Ne pas affaiblir la politique Nginx d'entrée (`ops/docker/nginx/`) :
  source proxy autorisée, HTTPS déclaré, hôte public connu, une seule IP cliente.

**Périmètre.** SIM-PROJECTS est hors de ce dépôt. Ne pas inventer de règle
métier : demander. Limiter le diff aux fichiers nécessaires.

## Pour terminer une modification

1. Tests serveur (et navigateur si un parcours ou l'interface change).
2. `npm run verify` vert localement ; intégration si l'API ou la base change.
3. Résumer : fichiers modifiés, migration éventuelle et son mode d'application,
   variantes à vérifier, points restant à contrôler manuellement.
4. Mettre à jour la doc concernée (`docs/`, `REFERENCE.md`) si le comportement,
   les migrations ou le déploiement changent.

## Repères

| Sujet | Où |
|---|---|
| Routes API | `server/api/routes/*.js`, enregistrées dans `server/api/server.js` |
| Back-office | `src/components/admin/sections/` |
| Portail formateur | `src/pages/TrainerPortalPage.tsx`, `trainerPortalRoutes.js` |
| Variantes | `src/lib/siteVariant*.ts` |
| Release / reprise | `scripts/deploy-multisite-to-vm.sh`, `scripts/release-multisite-remote.sh`, `docs/deploiement-final.md` |
| Sauvegardes | `scripts/backup/`, `docs/sauvegardes-regulieres.md` |
| Garde réseau VM | `ops/release/` (service `simghef-network-guard`) |
| Historique d'exploitation | `docs/ops-access/` (archives, ne pas rejouer) |
