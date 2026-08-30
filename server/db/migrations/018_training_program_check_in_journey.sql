alter table training_programs
  add column if not exists check_in_journey_config jsonb not null default '[]'::jsonb;
