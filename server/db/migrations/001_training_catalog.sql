create table if not exists training_programs (
  id text primary key,
  slug text not null unique,
  site_variant text not null default 'simghef',
  title text not null,
  short_description text not null default '',
  hero_image_url text,
  reference text,
  public_target text[] not null default '{}',
  objectives text[] not null default '{}',
  content text[] not null default '{}',
  methods_and_tools text[] not null default '{}',
  evaluation_methods text[] not null default '{}',
  prerequisites text[] not null default '{}',
  duration text not null default '',
  pricing_note text not null default '',
  price text,
  in_situ_pricing text,
  location text,
  contact_phone text,
  contact_email text,
  participant_min integer,
  participant_max integer,
  registration_deadline text,
  registration_instructions text[] not null default '{}',
  trainers text[] not null default '{}',
  pedagogical_managers text[] not null default '{}',
  accessibility text,
  handicap_contact text,
  qualiopi_scope text not null default 'continuous_training',
  category text not null,
  subcategories text[] not null default '{}',
  document_assignments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint training_programs_category_check check (
    category in ('crisis', 'human_factors', 'procedures', 'regulatory')
  ),
  constraint training_programs_qualiopi_scope_check check (
    qualiopi_scope in (
      'out_of_scope',
      'continuous_training',
      'initial_training_internal',
      'certifying_training',
      'apprenticeship_cfa'
    )
  ),
  constraint training_programs_site_variant_check check (
    site_variant in ('simghef', 'soirees')
  )
);

create table if not exists training_sessions (
  id text primary key,
  program_id text not null references training_programs(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  site text not null default 'Centre de simulation SIMGHEF',
  room text not null default '',
  seats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists training_programs_category_idx
  on training_programs(category);

create index if not exists training_sessions_program_id_idx
  on training_sessions(program_id);

create index if not exists training_sessions_date_idx
  on training_sessions(date);

create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists training_programs_set_updated_at on training_programs;
create trigger training_programs_set_updated_at
before update on training_programs
for each row execute function set_updated_at();

drop trigger if exists training_sessions_set_updated_at on training_sessions;
create trigger training_sessions_set_updated_at
before update on training_sessions
for each row execute function set_updated_at();
