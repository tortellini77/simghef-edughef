alter table registrations
  add column if not exists service_head_email text,
  add column if not exists pole_head_email text;
