-- No retroactive generation or mail. Version 0 records existing assignments.
-- Repair only the exact original "full administrator" system profile. Custom
-- permissions, including intentional empty lists, remain authoritative.
update admin_access_profiles
set permissions=jsonb_set(permissions,'{views}',(permissions->'views') || '["documents"]'::jsonb)
where id='profile-admin-full' and system_profile=true
  and permissions='{"sections":["dashboard","content","formations","inscriptions","presences","formateur","documents","users","qualiopi","settings"],"views":["media","browse","create","registrations","registration_sessions","registration_journal","registration_checkins","registration_journey","registration_cnt","directory","accounts","qualiopi"]}'::jsonb;

create table if not exists trainer_mission_orders (
  id text primary key,
  session_id text not null,
  trainer_user_id text not null,
  version integer not null check (version >= 0),
  snapshot jsonb not null,
  generated_document_id text references session_generated_documents(id) on delete set null,
  generated_at timestamptz,
  confirmed_at timestamptz,
  revoked_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  unique(session_id, trainer_user_id, version)
);
create index if not exists trainer_mission_orders_pending_idx
  on trainer_mission_orders(created_at) where version > 0 and generated_at is null and revoked_at is null;

alter table session_generated_documents drop constraint if exists session_generated_documents_document_kind_check;
alter table session_generated_documents add constraint session_generated_documents_document_kind_check
  check (document_kind in ('session_attendance_sheet','candidate_bundle','attendance_certificate','trainer_mission_order'));

create or replace function trainer_mission_snapshot(session_key text, trainer_key text) returns jsonb
language sql stable as $$
  select jsonb_build_object('trainerName', u.full_name, 'trainerEmail', u.email,
    'programTitle', p.title, 'date', to_char(s.date, 'YYYY-MM-DD'),
    'startTime', to_char(s.start_time,'HH24:MI'), 'endTime',to_char(s.end_time,'HH24:MI'),
    'site',s.site,'room',s.room,'location',p.location,'mealIncluded',s.meal_included)
  from training_sessions s join training_programs p on p.id=s.program_id
  join training_session_trainers a on a.session_id=s.id
  join user_accounts u on u.id=a.user_id and u.account_role='trainer'
  where s.id=session_key and u.id=trainer_key
$$;

insert into trainer_mission_orders(id,session_id,trainer_user_id,version,snapshot)
select 'legacy:' || md5(a.session_id || ':' || a.user_id), a.session_id,a.user_id,0,
  trainer_mission_snapshot(a.session_id,a.user_id)
from training_session_trainers a join user_accounts u on u.id=a.user_id and u.account_role='trainer'
on conflict do nothing;

create or replace function refresh_trainer_mission_order(session_key text, trainer_key text) returns void
language plpgsql as $$
declare current_snapshot jsonb; previous trainer_mission_orders; next_version integer;
begin
  -- All writers, including generation, confirmation and SMTP, lock the session first.
  perform 1 from training_sessions where id=session_key for update;
  current_snapshot := trainer_mission_snapshot(session_key,trainer_key);
  select * into previous from trainer_mission_orders
    where session_id=session_key and trainer_user_id=trainer_key order by version desc limit 1;
  if current_snapshot is not null and previous.revoked_at is null and previous.snapshot=current_snapshot then return; end if;
  update trainer_mission_orders set revoked_at=coalesce(revoked_at,now())
    where session_id=session_key and trainer_user_id=trainer_key and revoked_at is null;
  update outbound_mail_jobs set status='archived',processing_started_at=null
    where metadata->>'trainerMissionOrderId' in
      (select id from trainer_mission_orders where session_id=session_key and trainer_user_id=trainer_key)
    and status in ('queued','processing','previewed','failed');
  if current_snapshot is null then return; end if;
  next_version := coalesce(previous.version,0)+1;
  insert into trainer_mission_orders(id,session_id,trainer_user_id,version,snapshot)
    values(md5(session_key || ':' || trainer_key || ':' || next_version),session_key,trainer_key,next_version,current_snapshot);
end $$;

create or replace function refresh_trainer_mission_assignment() returns trigger language plpgsql as $$
begin
  if TG_OP='DELETE' then
    perform refresh_trainer_mission_order(old.session_id,old.user_id);
    return old;
  end if;
  perform refresh_trainer_mission_order(new.session_id,new.user_id);
  return new;
end $$;
drop trigger if exists trainer_mission_assignment_changed on training_session_trainers;
create trigger trainer_mission_assignment_changed after insert or delete on training_session_trainers
  for each row execute function refresh_trainer_mission_assignment();

create or replace function refresh_trainer_mission_session() returns trigger language plpgsql as $$
declare trainer_key text;
begin
  for trainer_key in select user_id from training_session_trainers where session_id=new.id order by user_id loop
    perform refresh_trainer_mission_order(new.id,trainer_key);
  end loop;
  return new;
end $$;
drop trigger if exists trainer_mission_session_changed on training_sessions;
create trigger trainer_mission_session_changed after update of program_id,date,start_time,end_time,site,room,meal_included on training_sessions
  for each row when (old.* is distinct from new.*) execute function refresh_trainer_mission_session();

create or replace function refresh_trainer_mission_program() returns trigger language plpgsql as $$
declare session_key text; trainer_key text;
begin
  for session_key,trainer_key in select a.session_id,a.user_id from training_session_trainers a
    join training_sessions s on s.id=a.session_id where s.program_id=new.id order by a.session_id,a.user_id loop
    perform refresh_trainer_mission_order(session_key,trainer_key);
  end loop;
  return new;
end $$;
drop trigger if exists trainer_mission_program_changed on training_programs;
create trigger trainer_mission_program_changed after update of title,location on training_programs
  for each row when (old.title is distinct from new.title or old.location is distinct from new.location)
  execute function refresh_trainer_mission_program();

create or replace function refresh_trainer_mission_account() returns trigger language plpgsql as $$
declare session_key text;
begin
  for session_key in select session_id from training_session_trainers where user_id=new.id order by session_id loop
    perform refresh_trainer_mission_order(session_key,new.id);
  end loop;
  return new;
end $$;
drop trigger if exists trainer_mission_account_changed on user_accounts;
create trigger trainer_mission_account_changed after update of account_role,full_name,email on user_accounts
  for each row when (old.account_role is distinct from new.account_role or old.full_name is distinct from new.full_name or old.email is distinct from new.email)
  execute function refresh_trainer_mission_account();
