alter table if exists user_accounts
  add column if not exists professional_profile jsonb;
