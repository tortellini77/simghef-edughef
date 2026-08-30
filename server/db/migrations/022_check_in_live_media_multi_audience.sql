alter table if exists check_in_live_media
  add column if not exists audience_participant_emails jsonb not null default '[]'::jsonb;

alter table if exists check_in_live_media
  add column if not exists audience_participant_labels jsonb not null default '[]'::jsonb;
