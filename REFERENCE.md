# Référence technique — SIMGHEF

> État décrit : dépôt `tortellini77/simghef-edughef`, commit `2980294` (8 novembre 2026).
> 
> Cette référence décrit ce qui est vérifiable dans le dépôt et dans l’environnement de publication contrôlé. Les éléments d’infrastructure non versionnés sont explicitement indiqués **À CONFIRMER**. Elle ne remplace pas les secrets, sauvegardes privées ou procédures d’urgence.

## 1. Finalité et périmètre

SIMGHEF est le site de formation accessible via `https://simghef.tortellini.ovh`. Le dépôt est un monorepo applicatif qui produit aussi deux variantes partageant l’API et PostgreSQL :

| Variante | Domaine public | Port de la VM |
| --- | --- | --- |
| SIMGHEF | `simghef.tortellini.ovh` | 8083 |
| EduGHEF | `edughef.tortellini.ovh` | 8081 |
| Conférences | `edughef.conferences.tortellini.ovh` | 8082 |

La variante est choisie à la compilation par `VITE_SITE_VARIANT`. Les contenus et parcours publics diffèrent selon la variante ; l’API, l’authentification, les comptes et la base sont communs.

**Hors périmètre :** SIM-PROJECTS n’est ni analysé ni modifié par ce dépôt.

## 2. Architecture vérifiée

```text
Navigateur
  └─ reverse proxy Synology (non versionné) ─┬─ SIMGHEF web :8083
                                             ├─ EduGHEF web :8081
                                             └─ Conférences web :8082
                                                    └─ Nginx de chaque frontend
                                                         └─ API Express :3000
                                                              ├─ PostgreSQL 16
                                                              ├─ volume generated_documents
                                                              └─ SMTP / file outbound_mail_jobs
```

- **Frontend** : React 18, TypeScript, Vite, Tailwind CSS et React Router. Sources : `src/`.
- **API** : Node.js ESM, Express 4 et `pg`. Entrée : `server/api/server.js`.
- **Données** : PostgreSQL 16 ; migrations SQL dans `server/db/migrations/`.
- **Documents** : PDF générés par l’API, fichiers envoyés et volume Docker `generated_documents`.
- **E-mails** : Nodemailer et file transactionnelle `outbound_mail_jobs`. Un seul worker doit être actif en production.
- **Conteneurs** : `ops/docker/docker-compose.multisite.yml` lance `api`, `simghef-web`, `edughef-web` et `conferences-web`.

Le réseau Docker externe `simghef_default` relie l’API multisite à la base historique. Le proxy Synology, les certificats, les règles réseau et les secrets ne sont pas stockés dans Git.

## 3. Organisation du dépôt

| Chemin | Responsabilité |
| --- | --- |
| `src/` | application frontend, pages publiques, portail formateur et backoffice |
| `src/components/admin/` | interface et actions du backoffice |
| `src/lib/` | clients API, normalisation, règles de présentation et utilitaires frontend |
| `server/api/` | API Express, services métier, sécurité, PDF et worker e-mail |
| `server/api/routes/` | routes HTTP regroupées par domaine |
| `server/db/migrations/` | évolution irréversible et ordonnée du schéma PostgreSQL |
| `ops/docker/` | Dockerfiles, Compose et politique Nginx des trois variantes |
| `scripts/` | contrôles, recette, sauvegarde et publication contrôlée |
| `tests/browser/` | scénarios Playwright et accessibilité Axe |
| `docs/` | procédures spécialisées : déploiement, sauvegardes, RGPD, recette et lots |

## 4. Parcours fonctionnels principaux

### Public et inscriptions

Le catalogue expose les formations actives de la variante concernée. Les visiteurs peuvent créer et suivre une demande d’inscription ; le profil professionnel visiteur est distinct d’un compte authentifié. L’API protège les données non publiques : le catalogue ne doit jamais révéler les affectations formateur ou les adresses privées.

### Comptes, rôles et accès

Les cookies de session sont signés et séparés pour les comptes utilisateurs, les administrateurs, les formateurs individuels et le compte partagé Jour J. Les rôles normalisés incluent notamment participant, formateur et administrateur, avec profils de droits administratifs. Les garde-fous importants se trouvent dans :

- `server/api/routeAuthorization.js` ;
- `server/api/adminAccess.js` et `adminPermissionPolicy.js` ;
- `server/api/routes/accountRoutes.js` ;
- `server/api/routes/trainerPortalRoutes.js`.

Ne jamais considérer le masquage d’un bouton comme un contrôle d’accès : les routes API doivent rester protégées côté serveur.

### Backoffice

Le backoffice gère les formations et sessions, inscriptions, Jour J/présences, documents, comptes, Qualiopi, paramètres et opérations. Les sections frontend sont dans `src/components/admin/sections/`. Les écritures passent par les routes `/admin/*`, gardées globalement par `createAdminNamespaceGuard` après les seules entrées de connexion/réinitialisation autorisées publiquement.

### Portail formateur

`/formateur` donne accès aux missions affectées au compte individuel : ordre de mission, supports pédagogiques, préparation du groupe, Jour J, bilan et dossier annuel. L’accès à une mission est limité à son affectation. Les composants clés sont `TrainerPortalPage`, `TrainerMissionDocuments`, `TrainerPreparation` et `TrainerDevelopment`.

### Jour J, évaluation et suivi

Les routes `checkInRoutes` couvrent les présences, brouillons, listes de candidats, diffusion et clôture de session. Les campagnes de questionnaires et les relances sont persistées ; les documents de clôture et attestations sont générés côté API. Les règles de complétude doivent être modifiées conjointement avec leurs tests et les contrats frontend.

### Documents, Qualiopi et e-mails

Les pièces téléversées sont référencées par `uploaded_assets`. Les documents générés sont suivis séparément. Les ordres de mission et les preuves Qualiopi ont leurs services dédiés. Les envois sont placés dans une file avec idempotence, tentatives et bail de traitement : ne jamais envoyer directement un e-mail depuis une route métier sans respecter ce mécanisme.

## 5. Données et migrations

Les entités centrales vérifiables dans les migrations sont :

- programmes et sessions (`training_programs`, `training_sessions`) ;
- inscriptions, comptes et profils (`registrations`, `user_accounts`, `admin_accounts`) ;
- présences et Jour J (`check_in_records`, `check_in_drafts`, `check_in_session_statuses`) ;
- fichiers et documents (`uploaded_assets`, `session_generated_documents`, `document_delivery_logs`) ;
- Qualiopi, journal d’activité et droits ;
- file e-mail et campagnes de questionnaires ;
- affectations, ordres de mission et développement formateur.

Les migrations vont de `001_training_catalog.sql` à `050_standardize_simghef_session_capacities.sql`. Les préfixes 029 et 030 ont des doublons historiques : le nom complet du fichier, et non son préfixe seul, identifie une migration.

**Règle d’évolution :** toute modification persistante exige une migration SQL nouvelle, ordonnée et testée. Une migration appliquée n’est pas annulée par un simple revert Git. La procédure multisite vérifie les effets connus des migrations 035 et suivantes avant d’en appliquer une nouvelle.

## 6. API et conventions

L’API est HTTP JSON, servie derrière les frontends Nginx. Les familles de routes sont enregistrées dans `server/api/server.js` :

| Famille | Fichier de routes | Exemples de responsabilité |
| --- | --- | --- |
| cœur | `coreRoutes.js` | santé, readiness, contexte client, sitemap |
| comptes | `accountRoutes.js` | inscription/connexion, profil, mots de passe, comptes |
| programmes | `programRoutes.js` | catalogue, formations, sessions et administration |
| inscriptions | `registrationRoutes.js` | demandes, décisions et communications liées |
| Jour J | `checkInRoutes.js` | émargement, diffusion, clôture et questionnaires |
| formateurs | `trainerPortalRoutes.js`, `trainerDevelopmentRoutes.js` | missions, documents, préparation, bilan et dossier |
| opérations | `operationsRoutes.js`, `retentionRoutes.js` | journal, e-mails, conservation administrative |
| modèles / Qualiopi | `templateRoutes.js` | contenus, preuves, questionnaires et suggestions |

`/health` confirme la disponibilité du processus ; `/ready` dépend de PostgreSQL. Utiliser `/ready` pour vérifier une dépendance base, et ne pas confondre les deux contrôles.

## 7. Configuration et sécurité

La production refuse de démarrer si sa configuration est incomplète (`checkProductionConfig.js`). Les secrets sont fournis à Docker par un fichier d’environnement privé sur la VM, jamais par Git ou Notion. Parmi les paramètres sensibles figurent les secrets de session, les secrets de liens/questionnaires, les accès SMTP, `DATABASE_URL`, les origines publiques et les CIDR de proxy de confiance.

Mesures vérifiables : Helmet, CORS à liste d’origines, limitation des connexions et réinitialisations, cookies de session sécurisés, validation/normalisation des entrées, contrôle d’accès serveur et politique Nginx de proxy de confiance.

**À CONFIRMER avant tout changement réseau :** réservation des adresses proxy, persistance au redémarrage des règles hôte/NAS et configuration des certificats Synology.

## 8. Développement et tests

Prérequis : Node >= 22.12, npm et PostgreSQL 16 pour l’intégration.

```bash
npm install
npm install --prefix server/api
npm run typecheck
npm run lint
npm run test:server
npm run test:integration
npm run test:browser:fixture
npm run verify
```

`npm run verify` lance typecheck, lint, tests serveur, contrôles de release et les trois builds. La recette navigateur utilise Playwright et des données/API de test. GitHub Actions exécute ces contrôles sur Node 22, PostgreSQL 16 isolé, Chromium et audits de dépendances.

Pour une évolution : ajouter ou adapter les tests serveur, les migrations concernées et au moins un scénario navigateur si le parcours utilisateur ou l’interface change.

## 9. Publication, reprise et sauvegarde

La publication canonique utilise `scripts/deploy-multisite-to-vm.sh --prepare`, puis les phases distantes `activate` et `accept`. La préparation construit et valide sans arrêt ; l’activation impose une sauvegarde fraîche avec preuve de restauration, arrête les API, applique les migrations, redémarre API/frontends avec worker désactivé ; l’acceptation réactive un unique worker après recette.

Une sauvegarde chiffrée quotidienne est planifiée sur la VM à 02 h 10, récupérée par le NAS à 03 h et contrôlée à 04 h. La conservation configurée est de 7 quotidiens, 4 hebdomadaires et 30 jours de quarantaine. Consulter `docs/sauvegardes-regulieres.md` et `docs/ops-release-1.md` avant toute opération.

**Limites connues :** une sauvegarde/restauration applicative réussie ne démontre pas un RTO global ; NAS et VM restent sur le même réseau ; la clé privée de reprise est hors VM ; proxy et règles réseau privilégiées sont hors du paquet applicatif.

## 10. Méthode sûre pour ajouter une fonction

1. Définir le parcours, les rôles autorisés et les données minimales.
2. Identifier le domaine dans les routes et services existants ; éviter de contourner les helpers d’autorisation, de journalisation ou de file e-mail.
3. Ajouter la migration si le modèle persistant évolue, avec un effet réversible métier ou une stratégie de reprise explicite.
4. Implémenter contrat API, validation serveur, interface et états erreur/chargement/absence de données.
5. Ajouter tests serveur et navigateur proportionnés au risque ; vérifier mobile, clavier et accès refusés.
6. Exécuter `npm run verify`, l’intégration et la recette navigateur ; faire relire le diff.
7. Déployer par le protocole de release avec sauvegarde fraîche et preuve de restauration ; ne pas contourner les phases de préparation/activation/acceptation.

## 11. Sources complémentaires

- `docs/deploiement-final.md` : procédure de release et de reprise.
- `docs/sauvegardes-regulieres.md` : sauvegarde, NAS et conservation.
- `docs/trainer-portal-*.md` : portail formateur et ses lots.
- `docs/validation-utilisateur.md` : recette humaine.
- `docs/rgpd-*.md` : registre et conservation RGPD.
- `docs/audit-corrections-2026-11.md` : corrections et réserves d’audit.

## 12. Éléments à confirmer périodiquement

- version exacte réellement servie par la VM, si un déploiement partiel a eu lieu ;
- routes et certificats configurés dans le proxy Synology ;
- politique métier de conservation/purge des données (distincte des sauvegardes) ;
- essais humains par un formateur et une personne de l’administration ;
- objectifs métier RPO/RTO et conservation hors site.
