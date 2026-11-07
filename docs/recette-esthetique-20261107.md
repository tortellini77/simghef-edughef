# Finition visuelle du 7 novembre 2026

Périmètre : accueil public, en-tête commun, navigation et suivi pédagogique du portail formateur. Identité, contenu métier et parcours conservés. SIM-PROJECTS exclu.

## Corrections

- Les trois indicateurs d’accueil occupent une grille souple ; leurs libellés restent dans l’écran sur mobile.
- Le menu complet s’affiche à partir de 1280 px. En dessous, le menu compact évite le débordement constaté à 768 px. Le portail EduGHEF, sans ce menu de navigation, conserve directement sa commande d’apparence à toutes les largeurs.
- Les textes secondaires et indications de saisie sont plus lisibles. L’accent et la rubrique active sont assombris en mode clair pour atteindre le contraste requis sur leurs fonds.
- La navigation formateur utilise les couleurs de sélection prévues par le thème et un repère de focus clavier visible.
- Le formulaire d’objectif dispose de deux colonnes à partir du format tablette, puis d’une colonne sur mobile. Les champs utilisent les couleurs de saisie communes.
- Le dépôt PDF est présenté en français avec une icône et un repère de focus ; il conserve le sélecteur natif accessible, l’envoi immédiat, le verrouillage pendant l’opération et la réinitialisation du champ. Ce composant sert aux justificatifs de progression et au dossier annuel.
- Les boutons d’accueil et de connexion utilisent la couleur de texte du thème, y compris au survol.

## Validation

Contrôle visuel sur jeux de données synthétiques à 390 et 1280 px, complété par le portail à 768 px dans les deux thèmes. Contrôles automatisés de non-débordement, de focus du dépôt PDF et de contraste dans le contenu principal du portail ; parcours existants d’inscription, de missions, de documents, de suivi et d’administration conservés.

Résultats locaux : `npm run verify` réussi (111 tests serveur, 15 tests des contrôles de livraison, vérification des migrations et compilation des trois variantes) ; `npm run test:browser:fixture` réussi, 18 parcours navigateur. Aucun défaut axe détecté dans les zones auditées et les états testés.

La validation automatique ne remplace pas la recette métier par les futurs utilisateurs. Le contrôle de contraste est limité aux zones et états effectivement testés ; il ne constitue pas une certification globale d’accessibilité.

## Livraison

Cette évolution ne modifie ni l’API, ni les migrations, ni les données. La livraison prévue remplace uniquement les trois interfaces web, avec conservation des anciennes images et vérification que le conteneur API n’est pas redémarré. Les contrôles publics de santé, de confidentialité des routes formateur et du traitement des e-mails restent requis après activation.
