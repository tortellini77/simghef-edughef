create table trainer_development_actions (
 id text primary key, trainer_user_id text not null references user_accounts(id) on delete cascade,
 title text not null, origin text not null, note text not null default '',
 status text not null default 'proposed' check(status in ('proposed','agreed','in_progress','reevaluate','achieved','abandoned')),
 trainer_agreed_at timestamptz, manager_agreed_at timestamptz,
 history jsonb not null default '[]', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on trainer_development_actions(trainer_user_id,created_at);
create table trainer_annual_reviews (
 trainer_user_id text not null references user_accounts(id) on delete cascade, year integer not null check(year between 2026 and 2200),
 status text not null default 'draft' check(status in ('draft','submitted','validated','changes_requested')),
 no_new_diploma boolean not null default false, submitted_at timestamptz, validated_at timestamptz,
 validated_by text, history jsonb not null default '[]', review_note text not null default '', opened_at timestamptz not null default now(),
 primary key(trainer_user_id,year)
);
create table trainer_annual_documents (
 id text primary key, trainer_user_id text not null, year integer not null,
 kind text not null check(kind in ('cv','authorization','diploma')),
 asset_id text not null references uploaded_assets(id), created_at timestamptz not null default now(),
 foreign key(trainer_user_id,year) references trainer_annual_reviews(trainer_user_id,year) on delete cascade
);
create index on trainer_annual_documents(trainer_user_id,year,kind,created_at);
alter table qualiopi_evidence_items add column related_trainer_user_id text references user_accounts(id) on delete set null;
-- No retroactive mail campaign. Scheduler only opens campaigns on/after this baseline.
create table trainer_portal_automation_state (singleton boolean primary key default true check(singleton), enabled_at timestamptz not null default now());
insert into trainer_portal_automation_state(singleton) values(true);

-- Replace unsent legacy reminders through the scheduler; preserve sent history.
update outbound_mail_jobs set status='archived',processing_started_at=null where job_kind='trainer_session_reminder' and status in ('queued','previewed') and not(metadata ? 'trainerAutomation');

create table trainer_development_documents (
 id text primary key, action_id text not null references trainer_development_actions(id) on delete cascade,
 asset_id text not null references uploaded_assets(id), created_at timestamptz not null default now()
);
