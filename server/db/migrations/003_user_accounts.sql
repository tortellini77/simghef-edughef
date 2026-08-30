create table if not exists user_accounts (
  id text primary key,
  login text not null unique,
  email text not null unique,
  full_name text not null,
  phone text not null default '',
  site text not null default '',
  service text not null default '',
  password_hash text not null,
  reset_token text,
  reset_token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_accounts_email_idx
  on user_accounts(email);

drop trigger if exists user_accounts_set_updated_at on user_accounts;
create trigger user_accounts_set_updated_at
before update on user_accounts
for each row execute function set_updated_at();
