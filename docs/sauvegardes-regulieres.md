# SIMGHEF — sauvegardes régulières et conservation

## Périmètre et programmation

- VM SIMGHEF : sauvegarde complète quotidienne à **02 h 10**, heure Europe/Paris. La programmation remplace l’ancien export SQL de 02 h ; les anciens fichiers restent préservés.
- NAS DS1813+ : tâche **SIMGHEF - copie NAS quotidienne**, compte existant `admin`, chaque jour à **03 h 00**, dans le planificateur DSM. Le Mac n’est pas nécessaire à l’exécution.
- La base et les documents sont figés ensemble par suspension temporaire de l’API. Le script la relance également en cas d’erreur interceptée. Un délai maximal protège l’opération ; une erreur ne remplace jamais le dernier export réussi.
- Le paquet couvre PostgreSQL et ses pièces jointes, les documents générés, les images exactes de PostgreSQL/API/trois fronts, les descriptions des conteneurs, les configurations et les scripts de reprise.
- Chaque génération restaure et contrôle PostgreSQL, l’authentification synthétique, le catalogue et les trois fronts dans des conteneurs isolés, SMTP désactivé.
- Chiffrement CMS AES-256-GCM avant publication. La clé privée de reprise reste séparée, sur le Mac ; seul le certificat public est sur la VM. La clé SSH du NAS est une autre clé : elle ne déchiffre aucune sauvegarde.

## Transfert et droits

Le NAS récupère le paquet par SSH. La clé autorisée sur la VM est limitée à l’adresse `192.168.0.3`, à une commande fixe lisant uniquement le dernier paquet chiffré et à aucun terminal/transfert de ports. Le mot de passe administrateur NAS n’est pas copié sur la VM. L’utilisateur a explicitement autorisé cette clé dédiée.

L’identité du serveur est vérifiée strictement à partir de ses clés publiques relues par la connexion SSH déjà approuvée. Les noms de chemins contenant des espaces sont protégés. Trois fichiers plats seulement sont acceptés ; les liens et archives inattendues sont refusés. Les empreintes sont contrôlées avant publication et à leur emplacement final ; une copie ancienne ne peut pas être présentée comme celle du jour.

## Conservation

La rotation concerne **uniquement `Simghef-backup/periodic`** :

- 7 points quotidiens ;
- 4 points hebdomadaires, dont celui de la semaine en cours actualisé après chaque copie réussie ;
- les points sortants sont déplacés en quarantaine pendant au moins 30 jours avant suppression ;
- la date de quarantaine est celle du retrait de la rotation, pas celle de l’ancienne sauvegarde ;
- les fichiers de la première sauvegarde manuelle, à la racine du dossier, sont exclus de toute purge.

Les versions hebdomadaires utilisent des liens physiques : retirer le nom quotidien ne détruit pas le point hebdomadaire. Un transfert invalide ne déclenche aucune rotation. Les fichiers temporaires en clair de la nouvelle génération sont nettoyés après chiffrement.

Cette politique règle la conservation des **sauvegardes**, pas les durées métier des comptes, dossiers ou preuves pédagogiques ; aucune purge métier n’est déclenchée.

## Exploitation et reprise

- État serveur : `/srv/simghef/backups/periodic/last-success.json`, `last-failure.txt` et journal cron privé.
- État NAS : `periodic/last-success.txt`, `last-failure.txt` et `.automation/last-run.log`.
- Les échecs de transfert et une sauvegarde serveur absente/ancienne donnent un résultat DSM non nul. La distribution d’alertes dépend d’un service d’e-mail DSM configuré et testé ; une simple adresse de destinataire ne suffit pas.
- Reprise : choisir un point quotidien ou hebdomadaire, vérifier `SHA256SUMS`, déchiffrer `recovery.tar.cms` avec la clé conservée séparément, puis appliquer la procédure de reprise isolée avant toute restauration de production.
- Suspendre la programmation avant une opération de maintenance qui se superposerait à 02 h 10. Le serveur ne doit pas être mis à jour en parallèle d’une sauvegarde.
- Ne jamais publier les environnements, secrets, dumps ou journaux privés dans Git/Notion.

## Preuves et limites

Le premier paquet périodique a été produit le 7 novembre 2026 : restauration source réussie, transfert lancé par le NAS et double contrôle SHA-256 réussis. Le nouveau paquet a aussi été relu et déchiffré directement depuis le partage NAS pour un exercice applicatif isolé. Les résultats exacts sont consignés dans Notion et dans la preuve de restauration.

Les 4 tests de rotation/transfert vérifient la conservation des 7 jours/4 semaines, la quarantaine, la préservation de la copie manuelle et le refus d’un paquet corrompu, ancien ou contenant un lien.

Le NAS et la VM restent sur le même réseau : ils ne constituent pas une copie hors site. La configuration privilégiée du proxy NAS et du garde réseau n’est pas incluse dans le paquet applicatif. L’exercice applicatif ne suffit pas à fixer un RTO global, ni à garantir les alarmes si NAS et VM sont tous deux indisponibles. La garde de la clé de reprise hors du Mac doit être organisée séparément par le responsable.
