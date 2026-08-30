alter table if exists training_programs
  add column if not exists is_active boolean not null default true;
