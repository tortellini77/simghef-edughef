# Déploiement des variantes EduGHEF

Le frontend peut maintenant être construit en plusieurs variantes à partir du même code.

## Variantes disponibles

- `simghef` : site historique SIMGHEF
- `edughef` : portail d'entrée EduGHEF
- `conferences` : déclinaison "Conférences scientifiques"

La variante est contrôlée par la variable d'environnement :

```bash
VITE_SITE_VARIANT
```

## Commandes de build

### 1. Build SIMGHEF

```bash
VITE_SITE_VARIANT=simghef npm run build
```

### 2. Build portail EduGHEF

```bash
VITE_SITE_VARIANT=edughef npm run build
```

### 3. Build Conférences scientifiques

```bash
VITE_SITE_VARIANT=conferences npm run build
```

## Comportement actuel

### Variante `simghef`

- comportement existant conservé
- routes publiques habituelles
- back-office inchangé

### Variante `edughef`

- page portail dédiée en `/`
- deux liens de sortie :
  - `https://simghef.tortellini.ovh`
  - `https://edughef.conferences.tortellini.ovh`
- aucune dépendance au catalogue ni au back-office pour afficher la page

### Variante `conferences`

- base de marque disponible
- destinée à recevoir la déclinaison métier "Conférences scientifiques"

## Sous-domaines cibles

- `simghef.tortellini.ovh`
- `edughef.tortellini.ovh`
- `edughef.conferences.tortellini.ovh`

## Déploiement conseillé sur la VM

Le plus simple avec Docker est :

- `1` API partagée
- `3` frontends distincts
- `1` port local par sous-domaine

Les frontends exposent :

- `8083` -> `simghef.tortellini.ovh` pendant les tests du multisite
- `8081` -> `edughef.tortellini.ovh`
- `8082` -> `edughef.conferences.tortellini.ovh`

Chaque frontend reverse-proxy automatiquement `/api` vers l'API Docker interne, ce qui évite d'avoir à créer des règles Synology séparées pour `/api`.

## Fichiers Docker ajoutés

- [ops/docker/docker-compose.multisite.yml](/Users/lyvong/Documents/New%20project/project-bolt-sb1-vxabrape/project/ops/docker/docker-compose.multisite.yml)
- [ops/docker/frontend.Dockerfile](/Users/lyvong/Documents/New%20project/project-bolt-sb1-vxabrape/project/ops/docker/frontend.Dockerfile)
- [ops/docker/nginx/default.conf.template](/Users/lyvong/Documents/New%20project/project-bolt-sb1-vxabrape/project/ops/docker/nginx/default.conf.template)
- [ops/docker/api.env.example](/Users/lyvong/Documents/New%20project/project-bolt-sb1-vxabrape/project/ops/docker/api.env.example)

## Mise en place Docker

Depuis la VM :

```bash
cd /srv/simghef-multisite
cp api.env.example api.env
docker compose -f ops/docker/docker-compose.multisite.yml build
docker compose -f ops/docker/docker-compose.multisite.yml up -d
```

## Déploiement automatisé depuis le Mac

Le dépôt contient maintenant un script dédié :

- [scripts/deploy-multisite-to-vm.sh](/Users/lyvong/Documents/New%20project/project-bolt-sb1-vxabrape/project/scripts/deploy-multisite-to-vm.sh)

Utilisation par défaut :

```bash
cd /Users/lyvong/Documents/New\ project/project-bolt-sb1-vxabrape/project
./scripts/deploy-multisite-to-vm.sh
```

Par défaut, il :

- envoie le projet complet vers `/srv/simghef-multisite`
- conserve `ops/docker/api.env` s'il existe déjà sur la VM
- sinon tente de l'amorcer à partir de `/srv/simghef/.env.api` et `/srv/simghef/.env.smtp`
- reconstruit et relance la stack Docker multi-sites

Variables surchargeables si besoin :

```bash
VM_TARGET=simghef@192.168.0.136 \
REMOTE_DIR=/srv/simghef-multisite \
LEGACY_REMOTE_DIR=/srv/simghef \
./scripts/deploy-multisite-to-vm.sh
```

## Ports à utiliser sur le reverse proxy Synology

- `simghef.tortellini.ovh` -> `http://192.168.0.136:8080` pour le site actuel
- `edughef.tortellini.ovh` -> `http://192.168.0.136:8081`
- `edughef.conferences.tortellini.ovh` -> `http://192.168.0.136:8082`

Pendant la phase de test, la nouvelle variante SIMGHEF du multisite peut rester sur `8083` pour éviter le conflit avec le site historique déjà en production sur `8080`.

## Fichier `api.env`

Avant le lancement, il faut au minimum renseigner :

```env
DATABASE_URL=...
SMTP_HOST=...
SMTP_PORT=...
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM_EMAIL=...
```

Si tu gardes une seule API partagée entre les trois sites, `APP_PUBLIC_BASE_URL` peut rester sur l'URL principale SIMGHEF. Les liens générés au fil des actions utilisateur continueront en pratique à s'appuyer sur l'hôte de la requête quand il est disponible.

## Vérifications rapides

```bash
curl http://192.168.0.136:8080/
curl http://192.168.0.136:8083/
curl http://192.168.0.136:8081/
curl http://192.168.0.136:8082/
curl http://192.168.0.136:8080/api/health
curl http://192.168.0.136:8083/api/health
curl http://192.168.0.136:8082/api/health
```

## Vérifications admin

```bash
curl -I https://simghef.tortellini.ovh
curl -I https://edughef.tortellini.ovh
curl -I https://edughef.conferences.tortellini.ovh
```

Puis à tester dans le navigateur :

- connexion admin SIMGHEF
- connexion admin Conférences
- présence des programmes `site_variant=conferences`
- ouverture d'un flyer démo

## Étape suivante côté code

La prochaine étape recommandée est :

1. enrichir le canevas de création d'une conférence dans le back-office
2. finaliser les flyers réels et leurs visuels
3. brancher les contenus éditoriaux définitifs côté administration
4. valider les parcours d'inscription et de connexion sur les trois sous-domaines
