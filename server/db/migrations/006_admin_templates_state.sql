create table if not exists admin_templates_state (
  state_key text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into admin_templates_state (state_key, payload)
values (
  'global',
  jsonb_build_object(
    'attendanceCertificate', '',
    'attendanceSheetTemplate', '',
    'certificateReference', '',
    'signatoryName', '',
    'signatoryTitle', '',
    'centerSignatureDataUrl', '',
    'centerStampDataUrl', '',
    'documents', '[]'::jsonb
  )
)
on conflict (state_key) do nothing;
