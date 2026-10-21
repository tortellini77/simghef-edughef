# Validation TypeScript

Le projet contient deux périmètres TypeScript distincts :

- `tsconfig.app.json` contrôle le frontend sous `src/` ;
- `tsconfig.node.json` contrôle `vite.config.ts`.

Utiliser `npm run typecheck:full` pour vérifier les deux projets référencés. La commande échoue dès qu'un diagnostic existe.

Utiliser `npm run typecheck:report` pour afficher le nombre de diagnostics par périmètre et le total. Cette commande échoue elle aussi tant que la dette existe : elle sert à la mesurer, pas à transformer un échec en réussite.

`npm run typecheck` est conservé comme alias de `typecheck:full`.

À l'issue du Lot TS-0, l'échec du contrôle complet était attendu car la dette frontend existante n'était pas encore corrigée. Cet état historique est résolu après REG-1 : le contrôle complet ne doit désormais plus produire de diagnostic.

Les scripts de déploiement exécutent `scripts/run-deploy-typecheck.sh`. Le script affiche le rapport TypeScript complet et ne laisse poursuivre le déploiement que si le code de sortie est un succès, l'exécution du rapport est complète, le nombre de diagnostics est **zéro** et l'empreinte correspond exactement à la sortie vide approuvée. Toute erreur ajoutée, supprimée ou modifiée bloque le déploiement.

La baseline approuvée après REG-1 est de **zéro diagnostic**, avec l'empreinte SHA-256 de sortie vide `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`. Elle est volontairement écrite dans `scripts/run-deploy-typecheck.sh` et n'est jamais recalculée au déploiement. Cette baseline atteste uniquement l'absence de diagnostic TypeScript dans les deux projets contrôlés ; elle ne garantit pas l'absence de défaut fonctionnel dans l'application.

Le backend `server/` est actuellement en JavaScript et n'est pas couvert par TypeScript. Il continue d'être vérifié par ESLint et `npm run test:server`.
