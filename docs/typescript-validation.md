# Validation TypeScript

Le projet contient deux périmètres TypeScript distincts :

- `tsconfig.app.json` contrôle le frontend sous `src/` ;
- `tsconfig.node.json` contrôle `vite.config.ts`.

Utiliser `npm run typecheck:full` pour vérifier les deux projets référencés. La commande échoue dès qu'un diagnostic existe.

Utiliser `npm run typecheck:report` pour afficher le nombre de diagnostics par périmètre et le total. Cette commande échoue elle aussi tant que la dette existe : elle sert à la mesurer, pas à transformer un échec en réussite.

`npm run typecheck` est conservé comme alias de `typecheck:full`.

À l'issue du Lot TS-0, l'échec du contrôle complet est attendu car la dette frontend existante n'est pas corrigée dans ce lot. Ce résultat connu ne doit pas être interprété comme une nouvelle régression, mais il ne doit pas être rendu obligatoire dans la CI avant la réduction de cette dette.

Les scripts de déploiement exécutent `scripts/run-deploy-typecheck.sh`. Cette dérogation temporaire affiche le rapport TypeScript complet et ne laisse poursuivre le déploiement que si le nombre **et l'empreinte** des diagnostics correspondent exactement à la dette approuvée. Toute erreur ajoutée, supprimée ou modifiée bloque le déploiement. La dérogation doit être supprimée dès le retour à zéro diagnostic TypeScript ; les scripts de déploiement devront alors revenir à `npm run typecheck`.

La baseline approuvée après le lot TS-3C4 est de **45 diagnostics**, avec l'empreinte `cc41c094d14924399a1afef386d6184a6ada55681e294e19e59efc70bdbdbcbb`. Elle est volontairement écrite dans `scripts/run-deploy-typecheck.sh` et n'est jamais recalculée au déploiement. TS-3C4 a aligné les contrats des questionnaires, de leur import JSON et de leurs normaliseurs de stockage. Les 7 diagnostics supprimés ne changent ni les formats persistés ni les payloads. Le diagnostic restant dans `buildProgramFromForm` demeure visible : il correspond à une perte fonctionnelle préexistante de `isActive` et `knowledgeAudiences`, caractérisée mais volontairement non corrigée dans ce lot. Cette anomalie et sa correction proposée sont décrites dans `docs/questionnaire-overrides-persistence-note.md`.

Le backend `server/` est actuellement en JavaScript et n'est pas couvert par TypeScript. Il continue d'être vérifié par ESLint et `npm run test:server`.
