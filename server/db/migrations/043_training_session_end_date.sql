alter table training_sessions add column end_date date;
alter table training_sessions add constraint training_sessions_end_date_check check(end_date is null or end_date>=date);
create or replace function trainer_mission_snapshot(session_key text, trainer_key text) returns jsonb
language sql stable as $$
  select jsonb_build_object('trainerName', u.full_name, 'trainerEmail', u.email,
    'programTitle', p.title, 'date', to_char(s.date, 'YYYY-MM-DD'),
    'startTime', to_char(s.start_time,'HH24:MI'), 'endTime',to_char(s.end_time,'HH24:MI'),
    'site',s.site,'room',s.room,'location',p.location,'mealIncluded',s.meal_included) || case when s.end_date is not null then jsonb_build_object('endDate',to_char(s.end_date,'YYYY-MM-DD')) else '{}'::jsonb end
  from training_sessions s join training_programs p on p.id=s.program_id
  join training_session_trainers a on a.session_id=s.id
  join user_accounts u on u.id=a.user_id and u.account_role='trainer'
  where s.id=session_key and u.id=trainer_key
$$;

drop trigger trainer_mission_session_changed on training_sessions;
create trigger trainer_mission_session_changed after update of program_id,date,end_date,start_time,end_time,site,room,meal_included on training_sessions for each row when(old.* is distinct from new.*) execute function refresh_trainer_mission_session();
