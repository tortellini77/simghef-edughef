# Diagnostics TypeScript restants

Après TS-3C2, la dette TypeScript approuvée contient sept diagnostics. Ils sont volontairement conservés : les corriger dans ce lot modifierait un comportement hors périmètre ou nécessiterait une décision fonctionnelle distincte.

| Fichier | Diagnostic | Cause constatée | Traitement recommandé |
| --- | --- | --- | --- |
| `src/components/admin/adminPageUtils.ts:1770` | `TS2367` | La branche de compatibilité `soirees` est conservée alors que `ProgramFormState` ne déclare que les valeurs normalisées. Des données locales historiques peuvent encore contenir cette valeur brute. | Normaliser les programmes du stockage local dans un lot fonctionnel dédié, puis seulement retirer la branche. |
| `src/lib/siteVariantCatalog.ts:423` | `TS2367` | Le catalogue conserve la détection de `soirees` pour les programmes historiques, tandis que le contrat frontend courant ne déclare que `simghef` et `conferences`. | Définir et valider la stratégie de migration locale avant toute conversion automatique vers `conferences`. |
| `src/components/admin/useAdminComputedData.ts:190` | `TS7053` | La recherche administrative indexe `CATEGORY_LABELS`, prévu pour les catégories de visiteurs, avec une catégorie de formation. | Décider séparément si la recherche doit exposer les libellés de catégories de formation ; ce choix modifierait les résultats de recherche. |
| `src/components/admin/sections/AdminProgramsSection.tsx:1637` | `TS2322` | Le composant de champ partagé ne déclare pas la propriété `placeholder` transmise par le formulaire programme. | Revoir le contrat et le rendu du composant de champ dans un lot UI dédié. |
| `src/components/admin/sections/AdminRegistrationsSection.tsx:2673` | `TS2322` | Le composant `Field` est utilisé avec des enfants pour le journal des inscriptions, alors que son contrat ne les accepte pas. | Conserver pour le lot fonctionnel REG-1, documenté dans `registration-journal-search-legacy-note.md`. |
| `src/lib/adminInsights.ts:796` | `TS6133` | Un paramètre `session` n'est pas utilisé dans une construction d'insights administratifs. | Retirer ou employer ce paramètre dans un lot ciblé des insights, après vérification de son contrat d'appel. |
| `src/pages/AdminPage.tsx:878` | `TS2367` | Une comparaison vise la section historique `formateur`, absente de l'union `AdminSection` active. | Clarifier la route et la navigation administratives concernées avant de modifier le contrôle. |

La migration historique des personnalisations de page d'accueil reste également inchangée : voir `site-variant-templates-legacy-note.md`.
