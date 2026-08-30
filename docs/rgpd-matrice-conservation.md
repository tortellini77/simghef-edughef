# SIMGHEF - Matrice de conservation RGPD

Ce document formalise les durées de référence à appliquer dans l'application SIMGHEF.

## Principes

- Les durées ci-dessous sont des durées cibles d'exploitation.
- Une conservation plus longue reste possible si une obligation légale, comptable, probatoire ou contentieuse l'exige.
- Quand la conservation individuelle n'est plus nécessaire, privilégier l'archivage limité, la suppression ou l'agrégation/anonymisation.

## Tableau de conservation

| Traitement / catégorie | Contenu concerné | Durée de référence | Sort en fin de durée |
| --- | --- | --- | --- |
| Inscriptions et suivi administratif | demandes d'inscription, validations, annulations, participants, convocations | 5 ans | archivage limité ou suppression selon utilité probatoire |
| Émargement et parcours Jour J | identité, présence, signature, droit à l'image, FIAP, documents remis | 5 ans | archivage limité ou suppression |
| Compte utilisateur | identifiants, profil pro, coordonnées, historique documentaire | tant qu'utilisé, puis suppression/anonymisation après 3 ans d'inactivité | désactivation puis suppression si plus d'usage légitime |
| Documents post-session et historique de participation | attestations, supports, journaux de remise | 5 ans | archivage limité ou suppression |
| Questionnaires nominaux | pré-test, post-test, satisfaction, J+90 | 24 mois en base active, suppression au plus tard à 36 mois | anonymisation, agrégation statistique ou suppression |
| Réclamations | objet, description, suivi, réponse | 3 ans après clôture | suppression ou archivage restreint |
| Brouillons techniques du parcours Jour J | brouillon local/serveur, progression incomplète | 30 jours maximum | suppression automatique recommandée |
| Réinitialisation de mot de passe | jetons, traces de demande | 1 heure pour le jeton, 12 mois pour le journal de sécurité si conservé | expiration puis suppression |
| Journaux de sécurité | connexions, erreurs d'accès, rate limiting, opérations sensibles | 12 mois | purge tournante recommandée |

## Points d'attention opérationnels

- Les scénarios de simulation et cas cliniques de l'application sont fictifs et utilisent des noms imaginaires.
- Les zones de texte libre ne doivent pas contenir de données de santé nominatives ou d'identité patient.
- Les durées affichées sur la page publique "Mentions légales et RGPD" doivent rester cohérentes avec cette matrice.
- Une purge automatisée reste recommandée pour les brouillons, anciens journaux et réponses nominatives devenues inutiles.
