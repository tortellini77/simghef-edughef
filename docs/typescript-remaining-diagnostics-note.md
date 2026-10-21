# Diagnostics TypeScript restants

Après LEGACY-SITE-2, la dette TypeScript approuvée contient un seul diagnostic. La valeur historique `soirees` est désormais acceptée aux frontières de catalogue et de formulaire puis normalisée vers `conferences`, sans réécriture automatique des données locales. Ce diagnostic restant nécessite une décision fonctionnelle distincte.

| Fichier | Diagnostic | Cause constatée | Traitement recommandé |
| --- | --- | --- | --- |
| `src/components/admin/sections/AdminRegistrationsSection.tsx:2673` | `TS2322` | Le composant `Field` est utilisé avec des enfants pour le journal des inscriptions, alors que son contrat ne les accepte pas. | Conserver pour le lot fonctionnel REG-1, documenté dans `registration-journal-search-legacy-note.md`. |

La migration historique des personnalisations de page d'accueil reste également inchangée : voir `site-variant-templates-legacy-note.md`.
