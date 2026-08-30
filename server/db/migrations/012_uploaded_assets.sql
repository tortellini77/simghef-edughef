create table if not exists uploaded_assets (
  id text primary key,
  storage_kind text not null default 'document_source',
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes integer not null default 0,
  binary_data bytea not null,
  created_at timestamptz not null default now()
);

create index if not exists uploaded_assets_created_at_idx
  on uploaded_assets(created_at desc);

create index if not exists uploaded_assets_storage_kind_idx
  on uploaded_assets(storage_kind);
