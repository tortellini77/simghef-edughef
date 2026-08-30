# SIMGHEF - Registre simplifié des traitements

Document de travail pour le registre RGPD de l'application SIMGHEF.

## Responsable de traitement

- Organisme : SIMGHEF / GHEF
- Contact opérationnel RGPD : `simghef@ghef.fr`
- Finalité générale : gestion des formations par simulation en santé, parcours Jour J, questionnaires et suivi qualité

## Traitements principaux

### 1. Gestion des inscriptions

- Finalités : enregistrer les demandes, valider les inscriptions, préparer les sessions, informer les participants
- Données : identité, e-mail, téléphone, site, service, profil professionnel, statut de validation
- Personnes concernées : participants, cadres, responsables de validation
- Destinataires : équipes SIMGHEF habilitées, responsables de validation si nécessaire
- Base : exécution du service demandé et intérêt légitime d'organisation
- Durée : 5 ans

### 2. Compte utilisateur

- Finalités : authentification, accès à l'historique, récupération des documents, gestion du profil
- Données : identifiant, e-mail, mot de passe hashé, coordonnées, profil professionnel
- Personnes concernées : utilisateurs créant un compte
- Destinataires : équipes habilitées, administrateurs techniques
- Base : exécution du service demandé
- Durée : tant que le compte est utilisé, puis suppression ou anonymisation après 3 ans d'inactivité

### 3. Parcours Jour J et émargement

- Finalités : identifier le participant, recueillir l'émargement, tracer la présence, remettre les documents
- Données : identité, e-mail, service, site, signature, droit à l'image, progression de parcours
- Personnes concernées : participants présents en session
- Destinataires : équipes SIMGHEF habilitées
- Base : exécution du service demandé et obligations de traçabilité de formation
- Durée : 5 ans

### 4. Questionnaires pédagogiques et qualité

- Finalités : mesurer les acquis, la satisfaction, les suggestions d'amélioration et le suivi J+90
- Données : réponses aux pré-tests, post-tests, satisfaction, verbatim et questionnaires J+90
- Personnes concernées : participants aux formations
- Destinataires : équipes SIMGHEF habilitées, responsables qualité
- Base : intérêt légitime d'amélioration continue et suivi qualité
- Durée : 24 mois en base active, puis anonymisation, agrégation ou suppression, avec suppression au plus tard à 36 mois si plus d'utilité

### 5. Réclamations

- Finalités : enregistrer, instruire et clôturer les réclamations
- Données : objet, description, attentes, lien avec une session ou une inscription
- Personnes concernées : utilisateurs déposant une réclamation
- Destinataires : personnes habilitées à traiter la réclamation
- Base : intérêt légitime et obligation de suivi qualité
- Durée : 3 ans après clôture

### 6. Sécurité des accès

- Finalités : authentification, réinitialisation de mot de passe, prévention des abus
- Données : identifiant, e-mail, sessions, jetons de reset hashés, journaux techniques
- Personnes concernées : utilisateurs, formateurs, administrateurs
- Destinataires : administrateurs techniques habilités
- Base : intérêt légitime de sécurité
- Durée : jeton 1 heure, journaux 12 mois recommandés

## Mesures organisationnelles et techniques déjà visibles dans le projet

- CORS avec whitelist
- Helmet
- rate limiting sur les routes sensibles
- jetons de réinitialisation hashés
- séparation des rôles utilisateur / formateur / administration
- absence d'archivage vidéo des sessions

## Mention métier importante

- Les scénarios intégrés à l'application sont fictifs, écrits de toutes pièces, avec des noms imaginaires.
- Les utilisateurs doivent éviter toute donnée patient nominative dans les zones de texte libre.
