# Portail formateurs — documents et ordres de mission

[Tâche et décisions Notion](https://app.notion.com/p/410bfd4895c581918582e689cdb675d2)

## Comportement

Les administrateurs gèrent l’audience des supports dans les documents liés à une formation. Les habilitations existantes du back-office continuent de contrôler ces actions. Une affectation documentaire sans audience conserve son usage participant. Un ancien éditeur omettant ce champ préserve l’audience déjà enregistrée.

Les missions héritent des fichiers de leur formation ayant l’audience « Formateurs » ou « Participants et formateurs ». Les supports réservés aux formateurs doivent être des fichiers internes privés. Les téléchargements vérifient le rôle et une affectation de la formation. Les réponses publiques du catalogue, le parcours candidat et les envois candidats excluent les supports réservés. Une référence au même fichier depuis un autre parcours ne permet pas de contourner la restriction.

Une nouvelle affectation crée un ordre en attente de génération. Le worker existant génère le PDF, stocke l’actif et met l’e-mail avec pièce jointe dans la file, au cours d’une transaction. Son traitement périodique est contrôlé par `MAIL_WORKER_ENABLED`. La génération peut fonctionner sans transport SMTP configuré, avec l’envoi restant en attente.

Le PDF contient l’identité, la formation, la date, les horaires, le lieu et les trois états du repas. La confirmation est explicite, authentifiée et répétable sans modifier sa date initiale. Une modification de ces informations remplace l’ordre par une nouvelle version à confirmer. Les versions précédentes et leurs confirmations restent dans l’historique administratif.

Le retrait d’affectation révoque les ordres et archive les envois en attente. Les accès ultérieurs au PDF et la confirmation sont refusés. Le worker vérifie encore l’affectation sous verrou de session avant de transmettre au transport SMTP. Une réaffectation crée une nouvelle version.

Les opérations générales d’archivage et de purge des documents Jour J excluent les ordres de mission afin de préserver leur historique.

## Affectations antérieures et reprise

La migration enregistre une version de référence 0 pour les affectations déjà présentes, avec leur instantané et sans fichier ni e-mail. L’administrateur peut déclencher explicitement leur première génération depuis Documents. Une nouvelle modification matérielle après migration crée également une version à envoyer.

Une erreur de génération est enregistrée et peut être reprise. Les erreurs SMTP suivent les délais et le nombre de tentatives de la file existante. Le back-office expose l’état et permet de reprendre un envoi après échec terminal. Un ordre envoyé ne peut pas être renvoyé par cette action.

La clé d’idempotence garantit une seule mise en file par version. SMTP ne fournit pas une transaction commune avec PostgreSQL. Une panne après acceptation du message mais avant enregistrement du succès peut donc provoquer une répétition lors de la reprise. Les tests de concurrence et de reprise ne constituent pas une garantie de livraison exactement une fois.

Le générateur utilise les polices PDF standard existantes. Un caractère non représentable provoque une erreur de génération visible, sans substitution silencieuse du nom. L’ajout d’une police Unicode embarquée reste nécessaire pour les identités hors du jeu de caractères pris en charge.

## Migration et intégration prévues

La branche dépend du correctif Jour J proposé dans la PR nº 3. Elle doit être revue avec cette dépendance avant intégration.

Le fichier `040_trainer_mission_orders.sql` crée le modèle et les fonctions de versionnement, étend les types des documents générés et installe les déclencheurs sur affectations, sessions, formations et comptes. Il corrige aussi la définition d’origine exacte du profil système « Administrateur complet », qui omettait la vue Documents malgré l’autorisation de la rubrique. Les profils personnalisés sont préservés.

Le parcours canonique reste `docs/deploiement-final.md`. Son runner `scripts/apply-release-migrations.sh` découvre 040 après les migrations enregistrées, exécute chaque fichier et son inscription au registre dans la même transaction et possède une sonde pour détecter les effets non enregistrés de 040. Les contrôles du dépôt comptent désormais 42 fichiers SQL.

Après autorisation distincte du déploiement, appliquer ce parcours avec les API arrêtées et un seul worker actif après la bascule. Contrôler le registre, l’absence de mise en file pour les versions 0, puis effectuer une recette autorisée sur les comptes prévus. Un retour à un ancien worker nécessite de maintenir les envois de mission désactivés ou archivés pendant le retour arrière, car l’ancien code ne connaît pas leur contrôle d’affectation. Aucune migration de suppression automatique de l’historique n’est fournie.

## Vérifications reproductibles

- `npm run verify` contrôle les types, le lint, les tests serveur, les protections de release et les trois builds.
- `npm run test:integration` applique les migrations sur PostgreSQL jetable. Il teste notamment la montée depuis 039 avec une affectation existante, l’enregistrement des audiences, les fichiers directs, les deux formateurs affectés à la même session, les versions, la confirmation, les erreurs de génération, les reprises, le SMTP simulé et le retrait d’affectation.
- `npm run test:browser:fixture` utilise la même base fictive puis Chromium pour les téléchargements, la confirmation, le suivi administratif et les parcours existants. Il produit les captures mobile et ordinateur dans `test-results/`.

Ces scripts sont réservés à la base jetable locale codée dans la fixture. La recette ne démontre pas un déploiement ou un envoi réel à un formateur.
