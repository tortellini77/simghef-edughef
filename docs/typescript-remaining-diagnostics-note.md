# Diagnostics TypeScript restants

Après FUNC-SEARCH-1, la dette TypeScript approuvée contient trois diagnostics. Ils sont volontairement conservés : les corriger dans ce lot modifierait un comportement hors périmètre ou nécessiterait une décision fonctionnelle distincte.

| Fichier | Diagnostic | Cause constatée | Traitement recommandé |
| --- | --- | --- | --- |
| `src/components/admin/adminPageUtils.ts:1770` | `TS2367` | La branche de compatibilité `soirees` est conservée alors que `ProgramFormState` ne déclare que les valeurs normalisées. Des données locales historiques peuvent encore contenir cette valeur brute. | Normaliser les programmes du stockage local dans un lot fonctionnel dédié, puis seulement retirer la branche. |
| `src/lib/siteVariantCatalog.ts:423` | `TS2367` | Le catalogue conserve la détection de `soirees` pour les programmes historiques, tandis que le contrat frontend courant ne déclare que `simghef` et `conferences`. | Définir et valider la stratégie de migration locale avant toute conversion automatique vers `conferences`. |
| `src/components/admin/sections/AdminRegistrationsSection.tsx:2673` | `TS2322` | Le composant `Field` est utilisé avec des enfants pour le journal des inscriptions, alors que son contrat ne les accepte pas. | Conserver pour le lot fonctionnel REG-1, documenté dans `registration-journal-search-legacy-note.md`. |

La migration historique des personnalisations de page d'accueil reste également inchangée : voir `site-variant-templates-legacy-note.md`.
