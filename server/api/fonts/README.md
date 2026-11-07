# Polices du PDF d’ordre de mission

Les fichiers TrueType sont conservés sans modification, compressés avec gzip. Le module les décompresse localement, choisit les glyphes disponibles et incorpore uniquement les sous-ensembles utilisés dans chaque PDF. Aucune police n’est téléchargée pendant une requête.

- DejaVu Sans provient du runtime LibreOffice/Poppler disponible lors de la préparation. La licence et les notices Bitstream/DejaVu sont reproduites dans `DejaVu-LICENSE.txt`. [Source du projet et licence](https://github.com/dejavu-fonts/dejavu-fonts)
- Unifont et Unifont Upper 15.0.06 proviennent des [fichiers TrueType officiels](https://www.unifoundry.com/pub/unifont/unifont-15.0.06/font-builds/). La redistribution utilise la SIL Open Font License 1.1 avec les notices de copyright reproduites dans `Unifont-OFL.txt`.

DejaVu Sans est prioritaire, notamment pour les formes contextuelles arabes. Unifont sert de repli pour les caractères absents de DejaVu. Un caractère absent des trois polices provoque une erreur explicite et ne devient pas un nom substitué ou une case vide.

Les répertoires `fonts/` et leurs licences font partie de l’image API. Les tests de packaging contrôlent leur présence et les tests PDF contrôlent les correspondances Unicode et le passage sur plusieurs pages.

## Empreintes SHA-256 des fichiers TrueType décompressés

- DejaVuSans.ttf — 7da195a74c55bef988d0d48f9508bd5d849425c1770dba5d7bfc6ce9ed848954
- unifont.ttf — 9282b6eff54eeca2e7f58c9a40a91049bd219f3e6a45fbee8eba013379b9af3a
- unifont_upper.ttf — 2c7035286fe16270c0c75b9de708c680fac3732dba5f85f9cce5c33f095c871c
