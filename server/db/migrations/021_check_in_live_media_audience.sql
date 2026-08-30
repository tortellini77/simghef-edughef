alter table if exists check_in_live_media
  add column if not exists audience_mode text not null default 'all';

alter table if exists check_in_live_media
  add column if not exists audience_discipline text;

alter table if exists check_in_live_media
  add column if not exists audience_participant_email text;

alter table if exists check_in_live_media
  add column if not exists audience_participant_label text;
