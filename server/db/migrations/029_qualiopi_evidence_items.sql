create table if not exists qualiopi_evidence_items (
  id text primary key,
  criterion_id text not null,
  indicator_id text not null,
  title text not null,
  expected_evidence text not null default '',
  owner text not null default '',
  owner_email text not null default '',
  due_date text not null default '',
  status text not null default 'missing'
    check (status in ('missing', 'in_progress', 'ready', 'to_review')),
  audit_workflow_status text not null default 'draft'
    check (audit_workflow_status in ('draft', 'to_verify', 'validated', 'archived')),
  audit_campaign text,
  related_program_id text references training_programs(id) on delete set null,
  related_document_title text not null default '',
  reminder_note text not null default '',
  internal_note text,
  source_kind text not null default 'manual'
    check (source_kind in ('manual', 'automatic')),
  proposal_key text,
  attachment_asset_id text,
  attachment_url text,
  attachment_file_name text,
  attachment_mime_type text,
  attachment_size_bytes integer not null default 0,
  attachment_items jsonb not null default '[]'::jsonb,
  external_link_url text,
  validated_for_audit_at timestamptz,
  validated_for_audit_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists qualiopi_evidence_items_indicator_id_idx
  on qualiopi_evidence_items(indicator_id);

create index if not exists qualiopi_evidence_items_status_idx
  on qualiopi_evidence_items(status, audit_workflow_status);

create index if not exists qualiopi_evidence_items_campaign_idx
  on qualiopi_evidence_items(audit_campaign)
  where audit_campaign is not null;

drop trigger if exists qualiopi_evidence_items_set_updated_at on qualiopi_evidence_items;
create trigger qualiopi_evidence_items_set_updated_at
before update on qualiopi_evidence_items
for each row execute function set_updated_at();

insert into qualiopi_evidence_items (
  id,
  criterion_id,
  indicator_id,
  title,
  expected_evidence,
  owner,
  owner_email,
  due_date,
  status,
  audit_workflow_status,
  audit_campaign,
  related_program_id,
  related_document_title,
  reminder_note,
  internal_note,
  source_kind,
  proposal_key,
  attachment_asset_id,
  attachment_url,
  attachment_file_name,
  attachment_mime_type,
  attachment_size_bytes,
  attachment_items,
  external_link_url,
  validated_for_audit_at,
  validated_for_audit_by,
  created_at,
  updated_at
)
select
  item.value->>'id',
  item.value->>'criterionId',
  coalesce(
    nullif(item.value->>'indicatorId', ''),
    case item.value->>'id'
      when 'q1-fiches-publiques' then 'indicator_1'
      when 'q2-analyse-besoin' then 'indicator_4'
      when 'q3-suivi-beneficiaires' then 'indicator_11'
      when 'q4-moyens-simulation' then 'indicator_17'
      when 'q5-competences-formateurs' then 'indicator_21'
      when 'q6-veille-reseau' then 'indicator_23'
      when 'q7-reclamations-amelioration' then 'indicator_32'
      else null
    end,
    case item.value->>'criterionId'
      when 'criterion_1' then 'indicator_1'
      when 'criterion_2' then 'indicator_4'
      when 'criterion_3' then 'indicator_9'
      when 'criterion_4' then 'indicator_17'
      when 'criterion_5' then 'indicator_21'
      when 'criterion_6' then 'indicator_23'
      when 'criterion_7' then 'indicator_30'
      else null
    end
  ),
  item.value->>'title',
  coalesce(item.value->>'expectedEvidence', ''),
  coalesce(item.value->>'owner', ''),
  coalesce(item.value->>'ownerEmail', ''),
  coalesce(item.value->>'dueDate', ''),
  coalesce(item.value->>'status', 'missing'),
  coalesce(item.value->>'auditWorkflowStatus', 'draft'),
  nullif(item.value->>'auditCampaign', ''),
  nullif(item.value->>'relatedProgramId', ''),
  coalesce(item.value->>'relatedDocumentTitle', ''),
  coalesce(item.value->>'reminderNote', ''),
  nullif(item.value->>'internalNote', ''),
  case
    when item.value->>'sourceKind' = 'automatic' then 'automatic'
    else 'manual'
  end,
  nullif(item.value->>'proposalKey', ''),
  nullif(item.value->>'attachmentAssetId', ''),
  nullif(item.value->>'attachmentUrl', ''),
  nullif(item.value->>'attachmentFileName', ''),
  nullif(item.value->>'attachmentMimeType', ''),
  case
    when coalesce(item.value->>'attachmentSizeBytes', '') ~ '^[0-9]+$' then (item.value->>'attachmentSizeBytes')::integer
    else 0
  end,
  case
    when jsonb_typeof(item.value->'attachmentItems') = 'array' then item.value->'attachmentItems'
    else '[]'::jsonb
  end,
  nullif(item.value->>'externalLinkUrl', ''),
  case
    when coalesce(item.value->>'validatedForAuditAt', '') <> '' then (item.value->>'validatedForAuditAt')::timestamptz
    else null
  end,
  nullif(item.value->>'validatedForAuditBy', ''),
  case
    when coalesce(item.value->>'createdAt', '') <> '' then (item.value->>'createdAt')::timestamptz
    else now()
  end,
  case
    when coalesce(item.value->>'updatedAt', '') <> '' then (item.value->>'updatedAt')::timestamptz
    else now()
  end
from admin_qualiopi_state state
cross join lateral jsonb_array_elements(state.payload) as item(value)
where state.state_key = 'global'
  and jsonb_typeof(state.payload) = 'array'
  and coalesce(item.value->>'id', '') <> ''
  and coalesce(item.value->>'criterionId', '') <> ''
  and not exists (
    select 1
    from qualiopi_evidence_items
    limit 1
  )
on conflict (id) do nothing;
