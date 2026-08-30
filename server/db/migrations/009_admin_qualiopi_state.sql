create table if not exists admin_qualiopi_state (
  state_key text primary key,
  payload jsonb not null default '[]'::jsonb,
  is_initialized boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table admin_qualiopi_state
  add column if not exists is_initialized boolean not null default false;

insert into admin_qualiopi_state (state_key, payload, is_initialized)
values ('global', '[]'::jsonb, false)
on conflict (state_key) do nothing;
