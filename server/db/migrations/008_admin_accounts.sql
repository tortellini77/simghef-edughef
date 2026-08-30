create table if not exists admin_accounts (
  username text primary key,
  aliases text[] not null default '{}',
  role text not null,
  label text not null default '',
  description text not null default '',
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint admin_accounts_role_check check (
    role in ('admin', 'secretary')
  )
);

create index if not exists admin_accounts_role_idx
  on admin_accounts(role);

drop trigger if exists admin_accounts_set_updated_at on admin_accounts;
create trigger admin_accounts_set_updated_at
before update on admin_accounts
for each row execute function set_updated_at();

insert into admin_accounts (username, aliases, role, label, description, password_hash)
values
  (
    'admin',
    array['administrateur'],
    'admin',
    'Administrateur',
    'Acces complet : fiches, documents, exports et reinitialisation.',
    'scrypt$simghef-admin-salt$010dcac8888fe2f7824f98987633192843c38e9fe135f01f7b1b1f8e725116e5cb478c02a733e55d5dbf4fa817687f85ff94ac4aa0e4665630fa6c050b0af3db'
  ),
  (
    'secretaire',
    array['secrétaire', 'secretariat', 'secrétariat'],
    'secretary',
    'Secretaire',
    'Suivi des sessions, inscriptions, emargements et exports.',
    'scrypt$simghef-secretary-salt$9ec4d8e85b57b83cc49e5e2fcd82507c94cb642fbbd3e189348ce6e5cd91819467fff61c2af4c4516d6ba68fcc89395419700c483ef30dc19468ab28ea589da6'
  )
on conflict (username) do nothing;
