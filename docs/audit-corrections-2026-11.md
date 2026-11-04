# Corrections de l'audit SIMGHEF

Périmètre : SIMGHEF / EduGHEF / Conférences. SIM-PROJECTS exclu.
Référence initiale bd6668d. Suivi Notion :
https://app.notion.com/p/40ebfd4895c5815c93e7ffae5c7d8be8

## Couverture et limites de clôture

| Constat | Traitement dans la branche | Clôture |
|---|---|---|
| F01 | Identité, date et statut reconstruits serveur ; contrôle programme/session/activité ; participants nettoyés ; invités limités aux conférences | Tests unitaires et PostgreSQL ; règles existantes conservées |
| F02 | Authentification et propriété pour annulation ; acteur serveur | Refus anonyme/tiers, propriétaire accepté sur DB réelle |
| F03 | Permissions de section serveur et ensembles explicitement vides conservés | Appel direct secrétariat refusé pour formation ; admin autorisé |
| F04 | SheetJS officiel 0.20.3, worker borné à 10 s, limites fichier/feuilles/lignes et signature de format | Import XLSX réel et refus de fichiers testés navigateur ; XLS/CSV préservés |
| F05 | Router 7, Vite 7, ESLint maintenu, dépendances transitives corrigées | Audit npm sans alerte connue à la vérification ; builds et tests |
| F06 | Proxy limité aux réseaux privés/locaux configurables ; liens de production limités aux origines configurées | Injection Host testée ; filtrage hôte/persistance encore à valider avec privilèges d'exploitation |
| F07 | Verrou transactionnel par session avant recherche des doublons ; doublons internes au groupe refusés ; retry propriétaire idempotent | Deux créations simultanées : 201/409, places cohérentes ; ordre de verrous préservé |
| F08 | Inscription, places et notifications dans la même transaction ; activation du worker après commit | Panne outbox injectée : aucune inscription ni place perdue |
| F09 | Focus initial, confinement Tab/Shift+Tab, arrière-plan inert et restitution | Recette à 390/1280 px et axe WCAG A/AA sur le dialogue |
| F10 | Canvas nommé, descriptions uniques et accompagnement explicite | Aucun faux dessin ou signature inventée ; une procédure métier équivalente hors tracé reste à valider si requise |
| F11 | Chargement des données privées conditionné au rôle ; retrait de l'état privé après sortie du rôle | Visiteur : aucune liste admin ; recette admin et formateur |
| F12 | Pagination par curseur, timeouts DB, parsing Excel hors thread UI, cache/compression des assets | Pages successives testées ; l'admin agrège encore les pages pour préserver ses calculs historiques ; volumétrie et budget terrain à mesurer |
| F13 | Readiness PostgreSQL distincte de liveness ; healthcheck image utilise readiness | DB indisponible : 503 sans détail sensible ; liveness indépendante |
| F14 | Limites CPU/RAM paramétrables, timeouts et procédure de surveillance/reprise | Images locales construites ; pas de haute disponibilité prétendue ; RPO/RTO à faire accepter |
| F15 | Procédure de reprise complète DB/fichiers/configuration/images explicitée ; garde existante de preuve de restauration maintenue | VM contrôlée en lecture seule ; sauvegarde fraîche/gzip valide ; nouvelle restauration complète/hors VM non réalisée ici |
| F16 | Commande verify, PostgreSQL réel, Playwright/axe, CI Node 22 avec DB dédiée | Tests locaux exécutés ; CI distante à observer sur la PR |
| F17 | docs/deploiement-final.md créé comme procédure canonique ; suivi Notion dédié | Anciennes pages à annoter comme historiques après lien de PR ; aucun statut de production inventé |
| F18 | Métadonnées par variante/route, canonical/social/noindex, robots et vraies 404 Nginx pour chemins inconnus | Recette route inconnue ; vérification Nginx ; sitemap dynamique limité aux fiches actives de la variante ; pré-rendu à évaluer selon objectifs de visibilité |
| F19 | Expiration locale du brouillon ; aperçu et purge technique contrôlée 30 jours/12 mois, auditée et réservée admin avec mot de passe | Test de refus et purge sur données fictives ; aucune purge production ; archivage/comptes/éléments probatoires exclus sans règle validée |
| F20 | Favicon propre au site | Présent dans les builds |

## Vérification reproductible

- `npm ci` et `npm ci --prefix server/api`.
- `npm run verify` : types, lint, tests serveur, contrôles release, trois builds.
- Démarrer la base PostgreSQL 16 jetable spécifiée dans le workflow CI.
- `npm run test:integration` puis `npm run test:browser:fixture` (séquentiels).
- Les scripts de recette n'acceptent pas DATABASE_URL comme cible ; ils remettent
  à zéro uniquement la base locale nommée simghef_audit. Ne pas utiliser ce nom
  pour une base de travail contenant des données à préserver.
- `npm audit` puis `npm audit --prefix server/api --omit=dev`.

Les overrides minimatch/glob corrigent les alertes des outils de développement.
Leur compatibilité est contrôlée par lint, les tests qui compilent via Vite et
les trois builds. Aucun `audit fix --force` ou downgrade automatique appliqué.
Les règles historiques React 18 sont conservées : les nouvelles règles liées
au React Compiler ne sont pas activées implicitement par la mise à jour du plugin.

## Vérifications VM réalisées le 4 novembre, lecture seule

API sur bd6668d ; frontends sur 4666fda ; conteneurs healthy ; ancien API arrêté,
worker nouveau true et aucun second worker actif observé. PostgreSQL : 39 entrées,
dernière 039. Disque : 38 % utilisé, 56 Gio environ disponibles au contrôle.
Sauvegarde du 4 novembre à 02h00 présente et gzip valide. HTTPS des trois domaines :
200 depuis la VM. Le volume generated_documents est actuellement vide selon un
inventaire effectué dans l'API, sans lecture de données nominatives.

nftables disabled/inactive ; absence de netfilter-persistent observée. Cela ne
prouve pas l'absence d'un autre mécanisme persistant. La lecture des règles
DOCKER-USER via sudo non interactif est refusée faute de mot de passe ; aucune
élévation, modification ou désactivation de sécurité réalisée. Aucun reboot.
La cible indépendante de sauvegarde, sa restauration complète actuelle et les
RPO/RTO n'ont pas été attestés. Ces points ne peuvent pas être clos par du code
ou par des tests sur une base fictive.

## Livraison et production

Cette branche est une proposition vérifiée localement, pas une preuve de
modification en production. Le déploiement, une purge métier, une nouvelle cible
de sauvegarde et toute modification du filtrage demandent une décision explicite.
Le correctif admin bd6668d reste couvert par ses tests et le parcours navigateur.
