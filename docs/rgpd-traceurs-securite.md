# SIMGHEF - Traceurs techniques et sécurité

Ce document résume les traceurs techniques et mesures de sécurité identifiés dans l'application.

## Traceurs et stockages utilisés

### 1. Cookies de session

- Utilité : maintenir les accès utilisateur, formateur, visiteur et administration
- Nature : strictement nécessaires au fonctionnement
- Consentement : non requis lorsqu'ils sont limités au service demandé

### 2. Stockage local du thème

- Utilité : mémoriser le thème clair / sombre choisi par l'utilisateur
- Nature : préférence locale sans finalité publicitaire

### 3. Brouillons locaux ou de session

- Utilité : reprendre un parcours Jour J interrompu sur smartphone ou tablette
- Nature : stockage technique lié au service demandé

## Ce qui n'a pas été identifié dans le code applicatif

- pas de Google Analytics
- pas de Matomo
- pas de Plausible
- pas de PostHog
- pas de Hotjar
- pas de Mixpanel
- pas de traceur publicitaire tiers
- pas d'archivage vidéo des sessions

## Mesures de sécurité déjà en place dans le projet

- Helmet pour les en-têtes de sécurité
- whitelist CORS
- rate limiting sur routes sensibles
- jetons de reset stockés sous forme hashée
- séparation des espaces utilisateur, formateur et administration

## Recommandations de suivi

- conserver cette liste à jour après chaque ajout d'outil tiers
- documenter tout nouveau traceur avant mise en production
- vérifier régulièrement qu'aucune bibliothèque front n'introduit un suivi tiers implicite
