create table if not exists check_in_trainer_attendance (
  id text primary key,
  session_id text not null references training_sessions(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  signature_data_url text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists check_in_trainer_attendance_session_idx
  on check_in_trainer_attendance(session_id, sort_order, updated_at desc);

drop trigger if exists check_in_trainer_attendance_set_updated_at on check_in_trainer_attendance;
create trigger check_in_trainer_attendance_set_updated_at
before update on check_in_trainer_attendance
for each row execute function set_updated_at();
