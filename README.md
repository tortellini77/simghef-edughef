# SIMGHEF / EduGHEF

Application web de formation qui sert trois sites à partir d'une seule base de
code, avec une API et une base PostgreSQL communes :

| Variante | Domaine | Port VM |
|---|---|---|
| SIMGHEF | `simghef.tortellini.ovh` | 8083 |
| EduGHEF (portail) | `edughef.tortellini.ovh` | 8081 |
| Conférences | `edughef.conferences.tortellini.ovh` | 8082 |

Fonctions principales : catalogue et inscriptions, comptes et rôles, back-office
(formations, sessions, inscriptions, documents, Qualiopi), portail formateur,
Jour J (émargement, questionnaires, clôture), PDF générés et file d'e-mails.

**Pile :** React 18, TypeScript, Vite, Tailwind, React Router · Node.js/Express,
PostgreSQL 16, Nodemailer · Docker Compose et Nginx derrière le proxy inversé
Synology.

> Architecture, données, API et sécurité : [REFERENCE.md](REFERENCE.md).
> Règles de travail (humains et agents) : [CLAUDE.md](CLAUDE.md).

## Démarrage local

Prérequis : Node.js >= 22.12 et npm. Docker est utile pour PostgreSQL.

```bash
npm ci
npm ci --prefix server/api
npm run dev                 # frontend sur http://localhost:5173
```

La variante affichée dépend de `VITE_SITE_VARIANT` (`simghef`, `edughef`,
`conferences`). Le serveur Vite transmet `/api/*` à `VITE_API_PROXY_TARGET`
(défaut `http://127.0.0.1:3000`) en retirant le préfixe `/api`, comme le fait
Nginx en production.

Pour lancer aussi l'API sur une base locale isolée, suivre
[docs/trainer-portal-local-validation.md](docs/trainer-portal-local-validation.md)
(PostgreSQL sur `127.0.0.1:5433`, migrations appliquées à la main, SMTP désactivé),
puis :

```bash
DATABASE_URL=postgresql://... APP_TIMEZONE=Europe/Paris npm --prefix server/api start
```

Les variables de l'API sont décrites dans
[ops/docker/api.env.example](ops/docker/api.env.example). En production, l'API
refuse de démarrer si la configuration est incomplète
(`server/api/checkProductionConfig.js`).

## Vérifications

```bash
npm run verify              # typecheck, lint, tests API, contrôles release, 3 builds
npm run test:integration    # API + PostgreSQL jetable sur 127.0.0.1:55439
npm run test:browser:fixture  # Playwright et Axe
```

Base jetable pour `test:integration` :

```bash
docker run --rm -d --name simghef-audit-pg -p 127.0.0.1:55439:5432 \
  -e POSTGRES_PASSWORD=audit-local-only -e POSTGRES_DB=simghef_audit postgres:16-alpine
```

GitHub Actions ([verify.yml](.github/workflows/verify.yml)) exécute ces contrôles,
plus les audits npm et le test de l'image Nginx, sur chaque PR et sur `main`.

## Organisation du dépôt

```text
src/                     frontend : pages publiques, back-office, portail formateur
server/api/              API Express, services métier, PDF, worker e-mail, tests
server/db/migrations/    migrations SQL ordonnées (jamais modifiées après application)
ops/docker/              Compose multisite, Dockerfile frontend, politique Nginx
ops/release/             garde réseau des ports publiés sur la VM
scripts/                 release, migrations, sauvegardes, recette
tests/browser/           scénarios Playwright
docs/                    procédures, RGPD, recettes, historique d'exploitation
```

## Déploiement

La mise en production est **manuelle et protégée**. Elle se fait en trois phases
(`prepare` → `activate` → `accept`) après une sauvegarde fraîche et une preuve
de restauration. Les scripts refusent de s'exécuter sans les autorisations
explicites prévues.

```bash
./scripts/deploy-multisite-to-vm.sh          # affiche le plan, sans rien exécuter
```

Lire [docs/deploiement-final.md](docs/deploiement-final.md) avant toute
opération. Voir aussi [docs/sauvegardes-regulieres.md](docs/sauvegardes-regulieres.md)
pour les sauvegardes et
[docs/multisite-migration-safety.md](docs/multisite-migration-safety.md) pour les
migrations.

Points d'exploitation à retenir :

- un seul worker e-mail actif en production ;
- l'ancien runtime (`simghef-api`, port 8080) doit rester arrêté ;
- les ports 8081–8083 ne sont accessibles que depuis le proxy Synology
  (service `simghef-network-guard` sur la VM) ;
- les secrets restent dans `ops/docker/api.env` sur la VM, jamais dans Git.

## Documentation

| Sujet | Fichier |
|---|---|
| Référence technique | [REFERENCE.md](REFERENCE.md) |
| Release et reprise | [docs/deploiement-final.md](docs/deploiement-final.md) |
| Sauvegardes | [docs/sauvegardes-regulieres.md](docs/sauvegardes-regulieres.md) |
| Portail formateur | [docs/trainer-portal-completion.md](docs/trainer-portal-completion.md) |
| Recette utilisateur | [docs/validation-utilisateur.md](docs/validation-utilisateur.md) |
| Corrections d'audit | [docs/audit-corrections-2026-11.md](docs/audit-corrections-2026-11.md) |
| RGPD | [docs/rgpd-registre-traitements.md](docs/rgpd-registre-traitements.md) |
| Feuille de route | [docs/simghef-edughef-roadmap.md](docs/simghef-edughef-roadmap.md) |
| Historique d'exploitation | [docs/ops-access/](docs/ops-access/) |

Les demandes d'évolution sont suivies dans Notion (modèle « Demande de
modification »).

Dépôt : [github.com/tortellini77/simghef-edughef](https://github.com/tortellini77/simghef-edughef)
