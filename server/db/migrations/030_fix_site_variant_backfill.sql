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
end;
