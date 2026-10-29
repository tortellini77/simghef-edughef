# OPS-CONFIG-1 — préparation de la configuration VM

## Matrice de conformité

Chaque cellule contient uniquement présence / conformité / action. La conformité est celle de la cible multisite : comparaison structurelle, pas validation de connexion SMTP ni de qualité cryptographique des identifiants SMTP/PostgreSQL. L’ancienne API doit être retirée de la bascule, pas reconfigurée pour coexister.

| Paramètre | API historique | API multisite |
|---|---|---|
| NODE_ENV | absent / non conforme / modification nécessaire | absent / non conforme / modification nécessaire |
| MAIL_WORKER_ENABLED | absent / non conforme / modification nécessaire | absent / non conforme / modification nécessaire |
| DATABASE_URL | présent / conforme / aucune modification | présent / conforme / aucune modification |
| SESSION_COOKIE_SECURE | absent / non conforme / modification nécessaire | absent / non conforme / modification nécessaire |
| APP_PUBLIC_BASE_URL | présent / conforme / aucune modification | présent / conforme / aucune modification |
| CORS_ALLOWED_ORIGINS | présent / non conforme / modification nécessaire | présent / conforme / aucune modification |
| SMTP_HOST | présent / conforme / aucune modification | présent / conforme / aucune modification |
| SMTP_PORT | présent / conforme / aucune modification | présent / conforme / aucune modification |
| SMTP_SECURE | présent / conforme / aucune modification | présent / conforme / aucune modification |
| SMTP_USER | présent / conforme / aucune modification | présent / conforme / aucune modification |
| SMTP_PASS | présent / conforme / aucune modification | présent / conforme / aucune modification |
| SMTP_FROM_EMAIL | présent / conforme / aucune modification | présent / conforme / aucune modification |
| SMTP_REQUIRE_TLS | présent / conforme / aucune modification | présent / conforme / aucune modification |
| SMTP_TLS_REJECT_UNAUTHORIZED | présent / conforme / aucune modification | présent / conforme / aucune modification |
| GENERATED_DOCUMENTS_ROOT | absent / non conforme / modification nécessaire | présent / conforme / aucune modification |
| SESSION_SECRET | absent / non conforme / modification nécessaire | absent / non conforme / modification nécessaire |
| FOLLOW_UP_QUESTIONNAIRE_SECRET | absent / non conforme / modification nécessaire | absent / non conforme / modification nécessaire |
| REGISTRATION_APPROVAL_SECRET | absent / non conforme / modification nécessaire | absent / non conforme / modification nécessaire |
| TRAINER_PASSWORD | absent / non conforme / modification nécessaire | absent / non conforme / modification nécessaire |

Le contrôle des trois secrets de signature suit le validateur local (minimum 32 caractères et rejet des valeurs de développement/placeholders). La présence est celle des variables injectées : un fallback historique du code n’est pas un secret de production configuré.

La conformité CORS historique est évaluée contre les trois origines multisites, pas contre son ancien périmètre de service. Le chemin documentaire historique absent est aussi un écart à la cible, pas une demande de modification de l’ancienne API.

## Modèle cible

[api.env.multisite-target.example](../ops/docker/api.env.multisite-target.example)
est un modèle local sans secrets, volontairement non exécutable en l'état.
Il ne doit jamais être copié aveuglément sur le fichier réel : les champs vides
ne sont pas des instructions pour effacer des valeurs existantes.

Aucune variable de confiance proxy fictive n'est ajoutée : le code lit
actuellement trust proxy=true en dur. Un fichier .env ne suffit pas à corriger
la chaîne d'en-têtes. La cible proxy reste conditionnée à l'inventaire extérieur.

Les variables SMTP déjà conformes et DATABASE_URL sont à préserver à l'identique.
Les trois secrets de signature et TRAINER_PASSWORD sont absents : une source de
secrets approuvée est requise avant exécution, sans génération ni remplacement
dans cette mission. S'il n'existe pas de valeur autorisée disponible, conserver
le blocage d'activation.

## Changements exacts à prévoir lors de la fenêtre autorisée

Aucun de ces changements n'a été exécuté.

1. Intégrer dans la configuration multisite réelle les sept paramètres manquants :
   NODE_ENV=production, MAIL_WORKER_ENABLED=false, SESSION_COOKIE_SECURE=true,
   SESSION_SECRET, FOLLOW_UP_QUESTIONNAIRE_SECRET, REGISTRATION_APPROVAL_SECRET
   et TRAINER_PASSWORD (valeurs provenant de la source autorisée).
2. Préserver l'accès PostgreSQL et les paramètres SMTP ; conserver les origines
   multisites déjà conformes et GENERATED_DOCUMENTS_ROOT. Ne pas éditer les
   paramètres de l'ancienne API pour essayer de rendre son worker désactivable :
   son code ignore cet interrupteur.
3. Préserver également les paramètres métier, AI, pool, timezone et mail non
   concernés ; ce modèle minimal ne constitue pas un remplacement complet.
   Aucune modification des secrets bootstrap ni de compte.
4. Préparer la correction coordonnée du proxy et, si nécessaire, de la confiance
   Express, après validation des pairs exacts. Les réglages précis ne peuvent
   pas être fournis tant que les IP/règles de l'équipement externe sont inconnues.
5. Vérifier la configuration candidate par le validateur, puis le smoke test de
   l'image isolée, avant tout arrêt de service. Une configuration incomplète reste
   bloquante. Utiliser un fichier candidat protégé hors de la release publique,
   pas un fichier de secrets committé.
6. Arrêter les deux anciennes API pendant la maintenance, migrer selon la chaîne
   validée et démarrer uniquement la nouvelle API sans worker. Aucune commande
   de modification du PostgreSQL ou des conteneurs n'est exécutée dans ce rapport.
7. L'activation du seul worker exige une seconde acceptation après les contrôles.

L'introduction de secrets explicites peut invalider des sessions, liens de
questionnaire ou d'approbation produits avec les anciens fallback. Prévoir
réauthentification et revue des liens déjà envoyés/préparés ; ne pas modifier
les enregistrements ou rejouer des courriels pour contourner ce changement.

## Transition des workers et interruptions

État observé : les deux API démarrent leur scheduler lorsque SMTP est configuré.
Elles ne supportent ni MAIL_WORKER_ENABLED ni la lease récente. Modifier une
variable ne permettrait donc pas de garder leurs API actives sans leurs workers.

Photographie de la file : 25 sent, 10 failed, aucun queued ni processing retourné.
Registre : 32 entrées. Ce sont des agrégats à un instant donné, pas une preuve
d'absence permanente d'envoi en cours. Aucun destinataire, contenu ou secret lu
dans les résultats ; aucune file modifiée.

Séquence prévue :

1. **Avant maintenance :** images construites, paramètres candidats validés,
   paquet de reprise conservé, sauvegarde préintervention récente vérifiée.
   Faire approuver le retrait de l'ancien accès API et la maîtrise des
   automatismes pouvant le relancer. Prévoir un message de maintenance.
2. **Geler les écritures et la création de courriels** sur tous les accès,
   y compris les ports directs de la VM et l'ancien port 8080. Coordonner les
   appelants et automatisations. Vérifier les agrégats et les envois en cours
   sans publier leurs données ; pas de drainage par envois forcés.
3. **Arrêter les deux anciennes API**, avec grâce de 60 secondes prévue par le
   script, puis vérifier leurs états arrêtés et l'absence d'autres workers
   connus/inconnus sur cette base. Une grâce de 60 secondes ne garantit pas
   qu'un envoi SMTP s'est achevé sans ambiguïté : conserver un contrôle de
   réconciliation des envois, sans remise en file automatique.
4. **Conserver PostgreSQL, Docker, les Nginx et les frontends statiques.**
   La sauvegarde planifiée peut continuer, mais elle ne remplace pas le dump
   préintervention contrôlé. Ne pas laisser une ancienne API active pour sauver
   une partie des parcours : son worker continuerait à partager la base.
5. **Appliquer la chaîne validée** dans la fenêtre autorisée, après contrôle de
   l'état vivant : réconciliation des effets 033/034, puis 035–039. Vérifier le
   registre final, types de jobs, contraintes/index et nouvelles colonnes.
   Aucune modification des SQL ni rejeu 001–032 pour remplir le registre.
6. **Démarrer la nouvelle API avec worker=false**, vérifier health, accès DB
   par contrôle autorisé, origines, sessions et confidentialité des documents.
   Relire les agrégats de file : aucun reset de statut, aucune insertion de job
   d'essai, aucun rejeu des dix failed. Vérifier que les tâches restent
   compatibles avec les nouveaux types/contraintes et les valeurs initiales
   des colonnes de retry/lease.
7. **Valider HTTPS et les parcours réels**, en conservant la maintenance.
   Réauthentifier si nécessaire après introduction des secrets explicites.
8. **Accepter explicitement le worker unique** : ancienne API toujours arrêtée,
   inventaire des workers refusant toute ancienne image/inconnue, puis
   MAIL_WORKER_ENABLED=true uniquement pour la nouvelle API. Vérifier health,
   SMTP configuré et inventaire montrant un seul worker compatible.
9. **Réouvrir les écritures**, surveiller erreurs et agrégats, conserver
   l'ancienne API arrêtée. Les traitements failed existants ne constituent pas
   une autorisation de retry. Ne pas supposer une livraison SMTP exactement
   une fois à partir du seul verrouillage SQL.

Interruption requise : toutes les fonctions dynamiques des trois sites et de
l'ancien frontend entre l'arrêt des deux API et l'acceptation des parcours.
Les pages statiques peuvent rester disponibles, mais les appels API seront
indisponibles ou afficheront une maintenance. L'ancien frontend restera sans
API tant qu'un routage compatible ou son retrait n'est pas décidé.
Les envois automatiques sont suspendus jusqu'à acceptation du worker unique.
Aucune durée chiffrée fiable n'a été mesurée ; la bascule n'est pas sans coupure.

Après 039, un retour applicatif seul n'est toujours pas sûr : ancien code
ignorant la classification des documents et les leases de courriels. Une reprise
doit suivre le paquet cohérent application/configuration/base/documents, avec
décision explicite sur les écritures et envois postérieurs. Aucune restauration
automatique ni retour arrière n'est prévu dans cette mission.

## HTTPS : constat et informations manquantes

Constaté sans modification :
- aucun listener 443 sur la VM ; Nginx système écoute sur 80 et cible 8080 ;
- les trois Nginx multisites transmettent X-Forwarded-Proto=$scheme,
  X-Forwarded-Port=$server_port et concatènent X-Forwarded-For ;
- entre ces Nginx et l'API, le protocole interne est HTTP ;
- Express utilise trust proxy=true ; les helpers de session donnent priorité
  au X-Forwarded-Proto reçu, et parfois au nom d'hôte transmis pour les liens.

Conséquence : le X-Forwarded-Proto extérieur est écrasé par HTTP dans la
configuration multisite observée. Il ne permet donc pas une identification
fiable du HTTPS client de bout en bout. SESSION_COOKIE_SECURE=true imposera
Secure indépendamment, mais ne réparera pas les URL, redirections ou la
confiance dans les autres en-têtes.

Informations à obtenir sur le proxy externe :
- équipement/processus, configuration active et administrateur responsable ;
- adresses sources vues par la VM, nombre et ordre des sauts, chemins alternatifs ;
- routes de chacun des trois domaines et de /api, y compris l'ancien accès 8080 ;
- terminaison TLS, certificat/SAN, renouvellement et transport vers la VM ;
- traitement de Host, X-Forwarded-Host, X-Forwarded-Proto, X-Forwarded-Port,
  X-Forwarded-For et Forwarded ;
- effacement ou remplacement des valeurs fournies par le client ;
- filtrage réseau empêchant le contournement via les ports HTTP directs ;
- possibilité d'un mode maintenance couvrant tous les chemins d'écriture.

Contrôles nécessaires avant activation :
1. Définir les pairs de confiance exacts, sans confiance universelle inventée.
2. Préparer la conservation d'un protocole HTTPS issu uniquement d'un proxy
   authentifié/filtré ; une simple reprise aveugle du header client est insuffisante.
3. Tester une requête HTTPS normale et une requête avec en-têtes usurpés :
   protocole, hôte, IP de limitation et port publics doivent rester corrects.
   Utiliser un banc isolé ou une instrumentation temporaire autorisée, pas un
   endpoint de diagnostic improvisé sur la production.
4. Vérifier certificats, redirections et liens émis pour chacun des trois domaines.
   Un curl HTTPS 200 ne prouve pas à lui seul le protocole perçu par Express.
5. Vérifier uniquement les attributs des cookies (Secure, HttpOnly, SameSite,
   Path/Domain attendus), sans journaliser leurs valeurs. Les tests de session
   réels restent soumis à l'autorisation de la fenêtre et à des comptes de test.
6. Vérifier que les accès directs non prévus ne contournent ni la maintenance,
   ni les protections de confiance et de limitation.

Aucun changement de proxy ni nouvelle règle de confiance appliqué.

## Automatismes : faits et incertitudes séparés

Identifiés : sauvegarde utilisateur quotidienne à 02h00 et scripts manuels
de déploiement dans le répertoire multisite. Aucun appel automatique de ces
scripts trouvé dans le périmètre lisible. Timers : huit tâches système
d'entretien, zéro timer utilisateur.

GitHub relu : zéro workflow et zéro webhook. Aucun déclencheur de déploiement
sur push effectivement identifié.

Non vérifiés : crontab root (sudo non interactif refusé), intégrations
extérieures et gestion du proxy HTTPS. Ce sont des risques résiduels, pas la
preuve d'un déclencheur actif. Ils n'empêchent pas la préparation locale ;
ils exigent une décision de risque avant un push susceptible d'avoir des effets
non observés, et la maîtrise des relances avant activation.

## Décisions et livrables

| Objet | Décision |
|---|---|
| Préparation locale/modèle pour VM | **GO** — matrice et modèle prêts, sans attendre indéfiniment les accès manquants |
| Application du modèle à la VM / phase prepare exécutable | **NO-GO en l'état** — valeurs approuvées manquantes et chaîne proxy non réglée ; toute écriture exige une autorisation distincte |
| Push contrôlé | **GO conditionnel** — aucun déclencheur identifié ; risque root/intégrations à accepter explicitement ou à lever avant exécution, nouveau contrôle Git nécessaire ; aucun push autorisé/exécuté ici |
| Activation production | **NO-GO** — configuration réelle, protocole HTTPS, maîtrise des anciens workers, sauvegarde/reprise et acceptation fonctionnelle restent requis |

Le GO conditionnel push n'affirme pas l'absence globale d'automatisation et
n'autorise aucune action dans cette mission. La préparation locale est terminée
indépendamment de cette réserve. Un push ne vaut jamais un GO d'activation.

Fichiers produits :
- matrice complète [JSON](ops-access/OPS-CONFIG-1-matrice.json) ;
- modèle [sans secrets](../ops/docker/api.env.multisite-target.example) ;
- présent plan de maintenance.

Aucun test serveur, audit npm, build ou restauration relancé : seuls un modèle
et des documents locaux ont changé. Les secrets des conteneurs ont été évalués
en mémoire, sans afficher leurs valeurs ; aucun .env de production modifié.

Contrôles locaux du livrable : absence de doublons de clés, champs secrets
vides, trois origines HTTPS, worker désactivé et refus du modèle incomplet par
le validateur. Matrice JSON contrôlée : uniquement des statuts, aucune valeur
secret. Main distante relue sans synchronisation :
7418e88a348bb0eeee1441cc1e20a5aa54e5e302, inchangée.
