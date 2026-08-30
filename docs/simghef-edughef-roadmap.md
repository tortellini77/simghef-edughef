# Feuille de route SIMGHEF / EduGHEF / Conférences

## Objectif

Document de synthèse pour reprendre rapidement le contexte fonctionnel et technique du projet sans relire tout l'historique de conversation.

Date de mise à jour: 2026-07-29

## Périmètre

Le projet repose sur une base de code unique qui sert maintenant 3 variantes:

- `simghef` : site principal de formations SIMGHEF
- `edughef` : portail d'entrée EduGHEF
- `conferences` : site EduGHEF Conférences scientifiques

## Sous-domaines et routage

- `https://simghef.tortellini.ovh` : site principal SIMGHEF
- `https://edughef.tortellini.ovh` : portail EduGHEF
- `https://edughef.conferences.tortellini.ovh` : site Conférences scientifiques

## Ports de la stack Docker multisite

- `8083` : frontend SIMGHEF multisite
- `8081` : frontend EduGHEF portail
- `8082` : frontend Conférences

Le reverse proxy public est géré sur le NAS Synology.

## Répertoires serveur

- ancien runtime historique : `/srv/simghef`
- runtime multisite Docker : `/srv/simghef-multisite`

## Architecture technique actuelle

- 1 API Node partagée
- 3 frontends distincts construits depuis la même base React/Vite
- PostgreSQL partagé avec le réseau Docker historique `simghef_default`
- reverse proxy Nginx embarqué dans chaque frontend Docker pour router `/api` vers l'API interne

## Fichiers techniques clés

- [ops/docker/docker-compose.multisite.yml](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/ops/docker/docker-compose.multisite.yml)
- [ops/docker/api.env.example](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/ops/docker/api.env.example)
- [scripts/deploy-multisite-to-vm.sh](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/scripts/deploy-multisite-to-vm.sh)
- [docs/edughef-variants-deploiement.md](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/docs/edughef-variants-deploiement.md)

## Ce qui a été mis en place

### 1. Variantes de site

- ajout du mécanisme `VITE_SITE_VARIANT`
- builds dédiés pour `simghef`, `edughef` et `conferences`
- adaptation du frontend selon la variante active

### 2. Portail EduGHEF

- page d'accueil dédiée
- navigation vers SIMGHEF
- navigation vers Conférences
- identité visuelle distincte, plus institutionnelle et scientifique
- animation du logo EduGHEF avec chute des éléments puis zoom frontal/recomposition

### 3. Site Conférences scientifiques

- remplace l'ancienne logique "soirées"
- wording métier harmonisé de `soirées` vers `conférences`
- identité graphique propre, distincte de SIMGHEF
- conservation de l'architecture frontend/back-office issue du socle SIMGHEF
- simplification du parcours d'inscription par rapport au site principal

### 4. Catalogue Conférences

- la rubrique publique orientée "formations" a été adaptée vers les conférences
- suppression de certains blocs devenus non pertinents pour ce contexte
- ajout d'une vitrine visuelle basée sur des flyers
- logique de démonstration avec plusieurs flyers de test

### 5. Flyers

- remplacement de l'idée de fiches formations par des flyers/posters
- composant type "shelf" inspiré d'un défilement visuel
- ouverture d'un flyer en vue détaillée
- canevas de flyer administrable
- plusieurs thèmes premium et canevas colorés de démonstration
- ajustements successifs sur:
  - alignement
  - taille de police
  - débordements de texte
  - zones titre / sous-titre / description / sujets abordés

### 6. Back-office Conférences

- adaptation progressive du back-office pour devenir natif Conférences
- séparation fonctionnelle du contenu SIMGHEF et Conférences
- programmes `site_variant=conferences`
- préparation d'un back-office plus cohérent avec les flyers et les conférences

### 7. Données et migration

- migration de renommage `soirees -> conferences`
- coexistence des programmes SIMGHEF et Conférences dans la même base
- gestion du champ `site_variant`

### 8. CORS / admin / reverse proxy

- correction des origines autorisées pour:
  - `https://simghef.tortellini.ovh`
  - `https://edughef.tortellini.ovh`
  - `https://edughef.conferences.tortellini.ovh`
- validation des prérequis CORS côté API
- le proxy Synology doit pointer chaque domaine vers le bon port Docker

### 9. Qualiopi

- réflexion engagée sur une rubrique hors session / institutionnelle
- objectif: constituer une todo list de justificatifs non générés automatiquement par les sessions
- cette partie reste à formaliser davantage dans le produit

## Décisions métier importantes

- utiliser `Conférences` partout à la place de `Soirées`
- garder une distinction de ton entre SIMGHEF et EduGHEF Conférences
- sur SIMGHEF, conserver la logique "formation"
- sur Conférences, employer la logique "conférence"
- le portail EduGHEF est une page d'aiguillage, pas un catalogue métier

## Etat actuel attendu

### SIMGHEF

- site principal de formations
- wording accueil et contact centré sur la formation
- footer et blocs d'accueil distincts de Conférences

### EduGHEF portail

- page d'entrée institutionnelle
- logo animé EduGHEF
- 2 cartes de navigation:
  - vers SIMGHEF
  - vers Conférences

### Conférences

- site dédié aux conférences scientifiques
- orientation certification périodique des professionnels
- catalogue visuel sous forme de flyers
- back-office à finaliser pour être totalement natif

## Dernière correction importante

Le bloc de contact de la page d'accueil SIMGHEF avait repris par erreur le wording Conférences.

Correction appliquée côté code pour rétablir la distinction:

- SIMGHEF: "formation / session / inscription"
- Conférences: "conférence / thématique / inscription"

Fichiers concernés:

- [src/lib/siteVariantTemplates.ts](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/src/lib/siteVariantTemplates.ts)
- [src/pages/LandingPage.tsx](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/src/pages/LandingPage.tsx)
- [src/components/SiteFooter.tsx](/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project/src/components/SiteFooter.tsx)

## Commande exacte de déploiement depuis le Mac

Depuis le dossier projet local:

```bash
cd "/Users/lyvong/Documents/New project/project-bolt-sb1-vxabrape/project"
VM_TARGET="simghef@192.168.0.136" \
REMOTE_DIR="/srv/simghef-multisite" \
LEGACY_REMOTE_DIR="/srv/simghef" \
./scripts/deploy-multisite-to-vm.sh
```

## Ce que fait cette commande

- lance `npm run typecheck`
- lance `npm run lint`
- archive le projet source
- l'envoie vers `/srv/simghef-multisite`
- conserve `ops/docker/api.env` s'il existe déjà sur le serveur
- applique la migration de renommage `soirees -> conferences` si présente
- reconstruit la stack Docker multisite
- relance les conteneurs
- vérifie HTTP sur les ports `8083`, `8081`, `8082` et l'API

## Commandes utiles côté serveur

### Vérifier les conteneurs

```bash
cd /srv/simghef-multisite
docker compose -f ops/docker/docker-compose.multisite.yml ps
```

### Vérifier l'API

```bash
curl -i http://127.0.0.1:8082/api/health
curl -i http://127.0.0.1:8083/api/health
```

### Vérifier les variables CORS dans l'API

```bash
cd /srv/simghef-multisite
docker compose -f ops/docker/docker-compose.multisite.yml exec api env | grep -E "CORS_ALLOWED_ORIGINS|APP_PUBLIC_BASE_URL"
```

## Points de vigilance

- le réseau Docker `simghef_default` doit exister sur la VM
- le conteneur PostgreSQL historique `simghef-postgres` doit rester accessible
- `ops/docker/api.env` doit contenir les bons paramètres SMTP et base de données
- le reverse proxy Synology doit viser les bons ports
- les DNS OVH doivent pointer vers l'accès public attendu

## Prochaines étapes recommandées

- finaliser un back-office 100 % natif Conférences
- stabiliser définitivement le canevas de création de flyer
- permettre une édition confortable des conférences, flyers et illustrations
- structurer la rubrique Qualiopi hors session / institutionnelle
- envisager un dépôt Git distant pour versionner proprement le travail local puis serveur

