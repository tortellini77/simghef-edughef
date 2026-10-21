# Classification persistée des documents source

La migration `039_uploaded_asset_document_visibility.sql` ajoute à `uploaded_assets` :

- `document_visibility` : `public`, `training_private`, `admin_private`, ou `NULL` pour les lignes historiques non classifiées ;
- `training_program_id` et `training_session_id` pour le contexte obligatoire des documents `training_private` ; ils forment une référence composite vers la session et son programme.

Les anciennes lignes ne sont pas reclassifiées. Un `document_source` historique avec une visibilité `NULL` reste réservé à l’administration : son usage public ne peut pas être déduit fiablement du seul type de stockage. L’inventaire à effectuer avant reclassement est :

```sql
select id, file_name, created_at
from uploaded_assets
where storage_kind = 'document_source'
  and document_visibility is null
order by created_at asc;
```

Les nouvelles sources de document créées par le back-office sont `admin_private` par défaut. Une publication requiert une visibilité `public` explicite dans une opération administrateur. Un document `training_private` créé par le back-office doit porter une session : le programme est relu depuis cette session et le serveur vérifie à chaque téléchargement une inscription confirmée non annulée ou une affectation formateur correspondante, sur cette session exacte. Un rattachement limité à un programme est refusé hors administration afin de ne pas donner accès à toutes les sessions de ce programme. Après suppression de sa session, la clé étrangère efface le contexte de la ligne sans supprimer le document ; ce document est alors refusé hors administration. Le compte Jour J partagé ne suffit jamais.

Les flyers et médias publics existants continuent d’utiliser leurs types de stockage publics dédiés (`program_hero`, `site_media_*`, `site_event_*`, `live_media_source`, `checkin_welcome_logo`) ; ils ne sont pas reclassifiés par cette migration.

Avant de reclasser une source historique, identifier les liens publics existants dans les modèles de documents et le catalogue. Aucun reclassement en `public` ne doit être effectué par lot ou par défaut.

Les documents pédagogiques existants référencés par les modèles doivent être inventoriés avant reclassement : la relation modèle → programme est persistée, mais elle ne porte pas aujourd’hui de portée de session. Ils ne sont donc pas reclassés automatiquement et restent réservés à l’administration tant qu’un rattachement de session explicite n’a pas été défini. Cette restriction privilégie la confidentialité ; la définition d’une portée programme explicite relève d’une décision métier et d’un modèle d’autorisation dédié.
