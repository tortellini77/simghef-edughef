create table if not exists admin_access_profiles (
  id text primary key,
  profile_key text not null unique,
  label text not null,
  description text not null default '',
  role text not null check (role in ('admin', 'secretary')),
  permissions jsonb not null default '{"sections":[],"views":[]}'::jsonb,
  system_profile boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_access_profiles_role_idx
  on admin_access_profiles(role);

drop trigger if exists admin_access_profiles_set_updated_at on admin_access_profiles;
create trigger admin_access_profiles_set_updated_at
before update on admin_access_profiles
for each row execute function set_updated_at();

insert into admin_access_profiles (id, profile_key, label, description, role, permissions, system_profile)
values
  (
    'profile-admin-full',
    'admin_full',
    'Administrateur complet',
    'Accès complet à toutes les rubriques et tous les onglets du back-office.',
    'admin',
    '{"sections":["dashboard","content","formations","inscriptions","presences","formateur","documents","users","qualiopi","settings"],"views":["media","browse","create","registrations","registration_sessions","registration_journal","registration_checkins","registration_journey","registration_cnt","directory","accounts","qualiopi"]}'::jsonb,
    true
  ),
  (
    'profile-secretary-standard',
    'secretary_standard',
    'Secrétariat standard',
    'Suivi quotidien des inscriptions, du Jour J, des documents et du parcours formateur.',
    'secretary',
    '{"sections":["dashboard","inscriptions","presences","formateur","documents","settings"],"views":["registrations","registration_sessions","registration_journal","registration_checkins","registration_journey","registration_cnt","documents"]}'::jsonb,
    true
  )
on conflict (id) do update
set
  profile_key = excluded.profile_key,
  label = excluded.label,
  description = excluded.description,
  role = excluded.role,
  permissions = excluded.permissions,
  system_profile = excluded.system_profile;

alter table admin_accounts
  add column if not exists email text not null default '',
  add column if not exists profile_id text references admin_access_profiles(id),
  add column if not exists reset_token text,
  add column if not exists reset_token_expires_at timestamptz;

update admin_accounts
set email = case
  when username = 'admin' then 'admin@simghef.local'
  when username = 'secretaire' then 'secretaire@simghef.local'
  else lower(username) || '@simghef.local'
end
where coalesce(email, '') = '';

update admin_accounts
set profile_id = case
  when role = 'admin' then 'profile-admin-full'
  else 'profile-secretary-standard'
end
where profile_id is null;

create unique index if not exists admin_accounts_email_unique_idx
  on admin_accounts (lower(email));
