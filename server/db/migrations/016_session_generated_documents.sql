create table if not exists session_generated_documents (
  id text primary key,
  program_id text not null references training_programs(id) on delete cascade,
  session_id text not null references training_sessions(id) on delete cascade,
  check_in_id text references check_in_records(id) on delete cascade,
  scope_key text not null,
  document_kind text not null check (document_kind in ('session_attendance_sheet', 'candidate_bundle', 'attendance_certificate')),
  status text not null default 'pending' check (status in ('pending', 'generated', 'queued', 'sent', 'missing', 'failed', 'archived')),
  uploaded_asset_id text references uploaded_assets(id) on delete set null,
  file_name text,
  storage_directory text,
  storage_path text,
  recipient_email text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  generated_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, document_kind, scope_key)
);

create index if not exists session_generated_documents_session_idx
  on session_generated_documents(session_id, document_kind, updated_at desc);

create index if not exists session_generated_documents_check_in_idx
  on session_generated_documents(check_in_id, document_kind, updated_at desc);

create index if not exists session_generated_documents_status_idx
  on session_generated_documents(status, updated_at desc);

drop trigger if exists session_generated_documents_set_updated_at on session_generated_documents;
create trigger session_generated_documents_set_updated_at
before update on session_generated_documents
for each row execute function set_updated_at();
