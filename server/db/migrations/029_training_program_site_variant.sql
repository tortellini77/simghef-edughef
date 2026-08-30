alter table training_programs
  add column if not exists site_variant text;

update training_programs
set site_variant = case
  when lower(coalesce(slug, '')) like '%soiree%'
    or lower(coalesce(reference, '')) like 'soiree%'
    or lower(coalesce(location, '')) like '%edughef%'
    or lower(coalesce(contact_email, '')) like 'edughef@%'
    or exists (
      select 1
      from unnest(coalesce(registration_instructions, '{}'::text[])) as registration_instruction
      where lower(registration_instruction) like '%soiree%'
    )
  then 'soirees'
  else 'simghef'
end
where site_variant is null;

alter table training_programs
  alter column site_variant set default 'simghef';

update training_programs
set site_variant = 'simghef'
where site_variant not in ('simghef', 'soirees') or site_variant is null;

alter table training_programs
  alter column site_variant set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'training_programs_site_variant_check'
  ) then
    alter table training_programs
      add constraint training_programs_site_variant_check
      check (site_variant in ('simghef', 'soirees'));
  end if;
end $$;
