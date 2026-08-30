update training_programs
set site_variant = 'conferences'
where site_variant = 'soirees';

alter table training_programs
  drop constraint if exists training_programs_site_variant_check;

alter table training_programs
  add constraint training_programs_site_variant_check
  check (site_variant in ('simghef', 'conferences'));
