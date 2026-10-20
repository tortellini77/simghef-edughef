# Recherche du journal des inscriptions — note REG-1

## Constat

`src/components/admin/sections/AdminRegistrationsSection.tsx` utilise `Field` autour de la recherche rapide du journal documentaire. Or `Field`, défini dans `src/components/admin/AdminShared.tsx`, représente un champ texte contrôlé et ne rend pas de propriété `children`.

Le diagnostic TypeScript `TS2322` associé est donc volontairement conservé dans TS-3C5 : la prop `children` n'appartient pas au contrat de `Field`.

## Comportement actuel et risque

Le champ JSX passé en enfant n'est pas rendu par `Field`. Corriger le type seul serait trompeur ; une correction réelle devrait remplacer ce montage par un conteneur adapté ou faire évoluer explicitement `Field`.

Une telle modification peut rendre disponible la recherche du journal documentaire ou modifier sa structure HTML, son comportement clavier et son apparence. Elle nécessite une validation fonctionnelle et visuelle dédiée.

## Périmètre recommandé pour REG-1

- caractériser le comportement actuel du journal documentaire ;
- choisir un composant de champ adapté sans modifier les autres usages de `Field` ;
- tester la recherche, le filtrage, l'accessibilité clavier et les états vides ;
- vérifier le rendu administratif sur les variantes de site.

REG-1 ne fait pas partie de TS-3C5. Cette branche ne modifie ni le rendu de `Field`, ni le champ de recherche, ni les règles du journal.
