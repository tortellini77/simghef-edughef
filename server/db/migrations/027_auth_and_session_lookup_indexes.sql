create index if not exists registrations_session_id_idx
  on registrations(session_id);

create index if not exists check_in_records_session_id_idx
  on check_in_records(session_id);

create index if not exists admin_accounts_reset_token_idx
  on admin_accounts(reset_token)
  where reset_token is not null;

create index if not exists user_accounts_reset_token_idx
  on user_accounts(reset_token)
  where reset_token is not null;
