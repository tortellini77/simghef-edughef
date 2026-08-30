# Mise En Service Internet Du MiniPC

## Pré-requis

- un nom de domaine ou sous-domaine, par exemple `formation.simghef.fr`
- une redirection du port `80` et du port `443` vers le miniPC
- le SMTP déjà fonctionnel

## Variables à prévoir pour l'API

Dans le fichier d'environnement du conteneur `api`, ajouter :

```env
APP_PUBLIC_BASE_URL=https://formation.simghef.fr
APP_TIMEZONE=Europe/Paris
```

`APP_PUBLIC_BASE_URL` permet :

- d'envoyer un lien direct de réinitialisation du mot de passe
- d'éviter de garder des liens locaux `http://192.168...`

## Reverse proxy HTTPS

Le plus simple est d'utiliser un reverse proxy dédié devant le frontend et l'API.

Objectif :

- `https://formation.simghef.fr/` -> frontend
- `https://formation.simghef.fr/api/*` -> API Node

Le dépôt contient maintenant une base d'exemple avec **Caddy** :

- [ops/caddy/Caddyfile.example](/Users/lyvong/Documents/New%20project/project-bolt-sb1-vxabrape/project/ops/caddy/Caddyfile.example)
- [ops/caddy/docker-compose.example.yml](/Users/lyvong/Documents/New%20project/project-bolt-sb1-vxabrape/project/ops/caddy/docker-compose.example.yml)

Principe :

- Caddy écoute en `80/443`
- Caddy récupère automatiquement le certificat TLS
- Caddy reverse-proxy ensuite tout vers `http://127.0.0.1:80`

Comme ton application répond déjà en local sur `http://localhost`, cela évite de modifier le code applicatif.

## Mise en place type avec Caddy sur la VM

1. créer un dossier :

```bash
mkdir -p /srv/simghef-caddy
cd /srv/simghef-caddy
```

2. copier les 2 fichiers d'exemple du dépôt :

- `Caddyfile.example` -> `Caddyfile`
- `docker-compose.example.yml` -> `docker-compose.yml`

3. remplacer `formation.simghef.fr` par ton vrai domaine

4. lancer :

```bash
docker compose up -d
```

5. vérifier :

```bash
docker logs simghef-caddy --tail 100
```

Tu dois voir la demande puis l'obtention du certificat.

## Prérequis réseau

- le domaine doit pointer vers l'IP publique de ton accès Internet
- le port `80` doit être redirigé vers la VM
- le port `443` doit être redirigé vers la VM
- aucun autre service ne doit déjà écouter en `80/443` sur la VM

## Vérifications minimales après ouverture Internet

```bash
curl -I https://formation.simghef.fr
curl https://formation.simghef.fr/api/health
```

Le second endpoint doit renvoyer un JSON de type :

```json
{"ok":true,"service":"simghef-api","smtp":"configured"}
```

## Test fonctionnel conseillé

1. ouvrir `https://formation.simghef.fr`
2. tester une inscription
3. tester `Mot de passe oublié`
4. vérifier que le lien reçu par mail ouvre bien `/compte` en mode réinitialisation
5. vérifier que les jobs mail passent en `sent`
