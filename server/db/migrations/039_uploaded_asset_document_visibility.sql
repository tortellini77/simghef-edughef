-- Keep legacy rows deliberately unclassified. Their visibility cannot be
-- inferred safely from storage_kind alone and they remain administrator-only.
alter table uploaded_assets
  add column if not exists document_visibility text;

alter table uploaded_assets
  add column if not exists training_program_id text;

alter table uploaded_assets
  add column if not exists training_session_id text;

-- A session identifier is globally unique, but the composite key makes the
-- program/session relationship explicit and rejects mismatched contexts.
alter table training_sessions
  add constraint training_sessions_id_program_id_key unique (id, program_id);

alter table uploaded_assets
  add constraint uploaded_assets_training_session_program_fkey
  foreign key (training_session_id, training_program_id)
  references training_sessions(id, program_id)
  on delete set null;

alter table uploaded_assets
  drop constraint if exists uploaded_assets_document_visibility_check;

alter table uploaded_assets
  add constraint uploaded_assets_document_visibility_check check (
    document_visibility is null
    or document_visibility in ('public', 'training_private', 'admin_private')
  );

alter table uploaded_assets
  drop constraint if exists uploaded_assets_training_private_context_check;

alter table uploaded_assets
  add constraint uploaded_assets_training_private_context_check check (
    (
      document_visibility = 'training_private'
      and (
        (training_program_id is null and training_session_id is null)
        or (training_program_id is not null and training_session_id is not null)
      )
    )
    or (
      document_visibility is distinct from 'training_private'
      and training_program_id is null
      and training_session_id is null
    )
  );

create index if not exists uploaded_assets_document_visibility_idx
  on uploaded_assets(document_visibility)
  where document_visibility is not null;

create index if not exists uploaded_assets_training_context_idx
  on uploaded_assets(training_program_id, training_session_id)
  where document_visibility = 'training_private';

comment on column uploaded_assets.document_visibility is
  'NULL = legacy unclassified (administrator-only); public, training_private or admin_private for explicitly classified assets.';
