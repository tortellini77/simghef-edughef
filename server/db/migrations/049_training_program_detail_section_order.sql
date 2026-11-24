alter table training_programs
  add column if not exists detail_section_order jsonb not null default '[]'::jsonb;
