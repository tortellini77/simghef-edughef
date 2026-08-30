# SIMGHEF / EduGHEF

Application web multisite pour :

- `simghef.tortellini.ovh` : site principal SIMGHEF
- `edughef.tortellini.ovh` : portail EduGHEF
- `edughef.conferences.tortellini.ovh` : site Conférences

Le projet repose sur une base de code unique React/Vite côté frontend et Node/Express côté API, avec variantes de build et déploiement Docker multisite.

## Variantes

La variable `VITE_SITE_VARIANT` pilote le site construit :

- `simghef`
- `edughef`
- `conferences`

Scripts disponibles :

```bash
npm run dev
npm run build
npm run build:simghef
npm run build:edughef
npm run build:conferences
npm run lint
npm run typecheck
npm run test:server
```

## Stack

- Frontend : React 18, Vite, TypeScript, Tailwind
- API : Node.js, Express, PostgreSQL
- Déploiement : Docker Compose multisite
- Reverse proxy public : NAS Synology

## Structure utile

```text
src/                 frontend public + back-office
server/api/          API Express
server/db/           migrations et seed SQL
ops/docker/          stack Docker multisite
scripts/             scripts de déploiement
docs/                documentation projet
```

## Développement local

Installer les dépendances :

```bash
npm install
cd server/api && npm install
```

Lancer le frontend :

```bash
npm run dev
```

Construire une variante spécifique :

```bash
VITE_SITE_VARIANT=simghef npm run build
VITE_SITE_VARIANT=edughef npm run build
VITE_SITE_VARIANT=conferences npm run build
```

## Déploiement serveur

Le déploiement multisite part du Mac vers la VM :

```bash
cd "/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project"
VM_TARGET="simghef@192.168.0.136" \
REMOTE_DIR="/srv/simghef-multisite" \
LEGACY_REMOTE_DIR="/srv/simghef" \
./scripts/deploy-multisite-to-vm.sh
```

Ce script :

- lance le `typecheck`
- lance le `lint`
- envoie les sources vers la VM
- conserve `ops/docker/api.env` côté serveur
- rebuild la stack Docker multisite
- redémarre les conteneurs

## Ports Docker utilisés

- `8083` : variante SIMGHEF
- `8081` : portail EduGHEF
- `8082` : variante Conférences

Le mapping public attendu sur Synology est :

- `simghef.tortellini.ovh` -> `192.168.0.136:8083`
- `edughef.tortellini.ovh` -> `192.168.0.136:8081`
- `edughef.conferences.tortellini.ovh` -> `192.168.0.136:8082`

## Docker multisite

Le fichier principal est :

[ops/docker/docker-compose.multisite.yml](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/ops/docker/docker-compose.multisite.yml)

Il démarre :

- `api`
- `simghef-web`
- `edughef-web`
- `conferences-web`

## Points d'attention

- la base PostgreSQL historique reste partagée via le réseau Docker `simghef_default`
- les contenus SIMGHEF et Conférences ont été séparés pour éviter les mélanges éditoriaux
- l'ancien runtime historique peut encore exister sur `8080`, distinct du multisite en `8083`

## Documentation interne

- [docs/simghef-edughef-roadmap.md](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/docs/simghef-edughef-roadmap.md)
- [docs/edughef-variants-deploiement.md](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/docs/edughef-variants-deploiement.md)
- [docs/automation-architecture.md](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/docs/automation-architecture.md)

## Git

Dépôt GitHub :

[https://github.com/tortellini77/simghef-edughef](https://github.com/tortellini77/simghef-edughef)
