create table if not exists qualiopi_audit_campaigns (
  id text primary key,
  label text not null,
  audit_date date,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists qualiopi_audit_campaigns_active_unique
  on qualiopi_audit_campaigns(is_active)
  where is_active = true;

with source_campaigns as (
  select
    trim(audit_campaign) as label,
    max(updated_at) as last_seen
  from qualiopi_evidence_items
  where audit_campaign is not null
    and trim(audit_campaign) <> ''
  group by trim(audit_campaign)
),
ranked_campaigns as (
  select
    label,
    last_seen,
    row_number() over (order by last_seen desc nulls last, label desc) as campaign_rank
  from source_campaigns
)
insert into qualiopi_audit_campaigns (
  id,
  label,
  audit_date,
  is_active,
  created_at
)
select
  'qualiopi-campaign-' || substr(md5(label), 1, 20),
  label,
  null,
  campaign_rank = 1,
  coalesce(last_seen, now())
from ranked_campaigns
on conflict (id) do nothing;
