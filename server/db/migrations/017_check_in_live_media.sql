create table if not exists check_in_live_media (
  id text primary key,
  session_id text not null unique,
  title text not null,
  media_type text not null,
  uploaded_asset_id text references uploaded_assets(id) on delete set null,
  source_url text,
  mime_type text,
  file_name text,
  is_active boolean not null default true,
  updated_by_role text,
  updated_by_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists check_in_live_media_session_idx
  on check_in_live_media(session_id);

create index if not exists check_in_live_media_updated_at_idx
  on check_in_live_media(updated_at desc);
