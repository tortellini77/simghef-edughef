# Diagnostics TypeScript restants

Après REG-1, les projets TypeScript contrôlés ne présentent aucun diagnostic. La recherche rapide du journal documentaire utilise désormais un champ local rendu explicitement, sans modifier le contrat du composant partagé `Field`.

Cette absence de dette TypeScript ne constitue pas une garantie d'absence de défaut fonctionnel. Les comportements historiques et les décisions fonctionnelles documentés, notamment la migration historique des personnalisations de page d'accueil, restent suivis indépendamment : voir `site-variant-templates-legacy-note.md`.
