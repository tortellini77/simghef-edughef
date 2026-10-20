# Note technique — migration historique des personnalisations d'accueil

`resolveSiteHomeForCurrentVariant` conserve volontairement un retour anticipé pour la variante SIMGHEF après les cas d'absence de données et de soirées/conférences. Le bloc qui suit ce retour contient une migration historique des personnalisations associées aux conférences ; il est donc inatteignable dans le comportement exécuté actuel.

Le lot TS-3C1 ne réactive pas cette migration : déplacer ou supprimer le retour modifierait le comportement des personnalisations SIMGHEF existantes. Le bloc est maintenu et typé pour conserver son contenu historique sans changer les formats persistés. Toute décision de réactivation devra faire l'objet d'un lot fonctionnel séparé, avec migration et validation des personnalisations existantes.
