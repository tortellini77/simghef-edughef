-- Programme 2027 issu de l'agenda partagé GHEF.
-- Les fiches sont volontairement minimales : contenu, horaires précis, salles et
-- conditions d'inscription seront complétés dans le back-office.

insert into training_programs (
  id, slug, site_variant, title, short_description, reference, public_target,
  objectives, content, methods_and_tools, evaluation_methods, prerequisites,
  duration, pricing_note, location, registration_instructions, trainers,
  pedagogical_managers, qualiopi_scope, category, subcategories, document_assignments,
  participant_min, participant_max
) values
  ('agenda-2027-top-stress', 'top-stress-2027', 'simghef', 'TOP Stress', 'Fiche de formation 2027 à compléter. Dates et capacités publiées selon l''agenda GHEF.', 'AGENDA-2027-TOP-STRESS', array['Professionnels médicaux et paramédicaux']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array[]::text[], 'À compléter', 'À compléter', 'Centre de simulation SIMGHEF', array['Inscription : modalités à compléter.']::text[], array[]::text[], array[]::text[], 'continuous_training', 'human_factors', array['teamwork']::text[], '[]'::jsonb, null, 12),
  ('agenda-2027-top-fatigue', 'top-fatigue-2027', 'simghef', 'TOP Fatigue', 'Fiche de formation 2027 à compléter. Dates et capacités publiées selon l''agenda GHEF.', 'AGENDA-2027-TOP-FATIGUE', array['Professionnels médicaux et paramédicaux']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array[]::text[], 'À compléter', 'À compléter', 'Centre de simulation SIMGHEF', array['Inscription : modalités à compléter.']::text[], array[]::text[], array[]::text[], 'continuous_training', 'human_factors', array['teamwork']::text[], '[]'::jsonb, null, 12),
  ('agenda-2027-top-motivation', 'top-motivation-2027', 'simghef', 'TOP Motivation', 'Fiche de formation 2027 à compléter. Dates et capacités publiées selon l''agenda GHEF.', 'AGENDA-2027-TOP-MOTIVATION', array['Professionnels médicaux et paramédicaux']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array[]::text[], 'À compléter', 'À compléter', 'Centre de simulation SIMGHEF', array['Inscription : modalités à compléter.']::text[], array[]::text[], array[]::text[], 'continuous_training', 'human_factors', array['teamwork']::text[], '[]'::jsonb, null, 9),
  ('agenda-2027-acr-adulte', 'acr-adulte-2027', 'simghef', 'ACR de l''adulte', 'Fiche de formation 2027 à compléter. Dates et capacités publiées selon l''agenda GHEF.', 'AGENDA-2027-ACR-ADULTE', array['Professionnels médicaux et paramédicaux']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array[]::text[], 'À compléter', 'À compléter', 'Centre de simulation SIMGHEF', array['Inscription : modalités à compléter.']::text[], array[]::text[], array[]::text[], 'continuous_training', 'crisis', array['care_units']::text[], '[]'::jsonb, null, 9),
  ('agenda-2027-detresses-adulte', 'detresses-vitales-adulte-2027', 'simghef', 'Détresses vitales de l''adulte', 'Fiche de formation 2027 à compléter. Dates et capacités publiées selon l''agenda GHEF.', 'AGENDA-2027-DETRESSES-ADULTE', array['Professionnels médicaux et paramédicaux']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array[]::text[], 'À compléter', 'À compléter', 'Centre de simulation SIMGHEF', array['Inscription : modalités à compléter.']::text[], array[]::text[], array[]::text[], 'continuous_training', 'crisis', array['care_units']::text[], '[]'::jsonb, null, 9),
  ('agenda-2027-detresses-enfant', 'detresses-vitales-enfant-2027', 'simghef', 'Détresses vitales de l''enfant', 'Fiche de formation 2027 à compléter. Dates et capacités publiées selon l''agenda GHEF.', 'AGENDA-2027-DETRESSES-ENFANT', array['Professionnels médicaux et paramédicaux']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array[]::text[], 'À compléter', 'À compléter', 'Centre de simulation SIMGHEF', array['Inscription : modalités à compléter.']::text[], array[]::text[], array[]::text[], 'continuous_training', 'crisis', array['pediatrics_neonatology']::text[], '[]'::jsonb, null, 9),
  ('agenda-2027-dv-soins-critiques', 'dv-soins-critiques-2027', 'simghef', 'DV en soins critiques (URG/SMUR/REA/BLOC)', 'Fiche de formation 2027 à compléter. Dates et capacités publiées selon l''agenda GHEF.', 'AGENDA-2027-DV-SOINS-CRITIQUES', array['Professionnels médicaux et paramédicaux']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array[]::text[], 'À compléter', 'À compléter', 'Centre de simulation SIMGHEF', array['Inscription : modalités à compléter.']::text[], array[]::text[], array[]::text[], 'continuous_training', 'crisis', array['critical_care']::text[], '[]'::jsonb, null, 9),
  ('agenda-2027-urgences-neonatales', 'urgences-neonatales-2027', 'simghef', 'Urgences néonatales', 'Fiche de formation 2027 à compléter. Dates et capacités publiées selon l''agenda GHEF.', 'AGENDA-2027-URGENCES-NEONATALES', array['Professionnels médicaux et paramédicaux']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array['À compléter']::text[], array[]::text[], 'À compléter', 'À compléter', 'Centre de simulation SIMGHEF', array['Inscription : modalités à compléter.']::text[], array[]::text[], array[]::text[], 'continuous_training', 'crisis', array['pediatrics_neonatology']::text[], '[]'::jsonb, null, 9)
on conflict (id) do update set
  title = excluded.title,
  short_description = excluded.short_description,
  category = excluded.category,
  subcategories = excluded.subcategories,
  updated_at = now();

with agenda(program_id, day, top_session) as (
  values
    ('agenda-2027-top-stress', '2027-01-27'::date, true),
    ('agenda-2027-acr-adulte', '2027-02-02'::date, false),
    ('agenda-2027-detresses-adulte', '2027-02-04'::date, false),
    ('agenda-2027-acr-adulte', '2027-02-05'::date, false),
    ('agenda-2027-top-stress', '2027-02-22'::date, true),
    ('agenda-2027-detresses-adulte', '2027-02-24'::date, false),
    ('agenda-2027-dv-soins-critiques', '2027-03-02'::date, false),
    ('agenda-2027-acr-adulte', '2027-03-04'::date, false),
    ('agenda-2027-detresses-enfant', '2027-03-05'::date, false),
    ('agenda-2027-dv-soins-critiques', '2027-03-11'::date, false),
    ('agenda-2027-detresses-adulte', '2027-03-12'::date, false),
    ('agenda-2027-top-stress', '2027-03-15'::date, true),
    ('agenda-2027-detresses-adulte', '2027-03-31'::date, false),
    ('agenda-2027-urgences-neonatales', '2027-04-01'::date, false),
    ('agenda-2027-top-fatigue', '2027-04-02'::date, true),
    ('agenda-2027-acr-adulte', '2027-04-29'::date, false),
    ('agenda-2027-detresses-adulte', '2027-04-30'::date, false),
    ('agenda-2027-detresses-enfant', '2027-05-04'::date, false),
    ('agenda-2027-urgences-neonatales', '2027-05-05'::date, false),
    ('agenda-2027-top-stress', '2027-05-10'::date, true),
    ('agenda-2027-top-fatigue', '2027-05-11'::date, true),
    ('agenda-2027-top-stress', '2027-05-21'::date, true),
    ('agenda-2027-detresses-adulte', '2027-05-27'::date, false),
    ('agenda-2027-dv-soins-critiques', '2027-05-28'::date, false),
    ('agenda-2027-detresses-enfant', '2027-06-03'::date, false),
    ('agenda-2027-top-fatigue', '2027-06-07'::date, true),
    ('agenda-2027-top-motivation', '2027-06-11'::date, false),
    ('agenda-2027-top-stress', '2027-06-18'::date, true),
    ('agenda-2027-detresses-adulte', '2027-06-22'::date, false),
    ('agenda-2027-acr-adulte', '2027-06-23'::date, false),
    ('agenda-2027-detresses-enfant', '2027-06-24'::date, false),
    ('agenda-2027-urgences-neonatales', '2027-06-29'::date, false)
)
insert into training_sessions (id, program_id, date, start_time, end_time, site, room, seats, meal_included)
select
  'agenda-2027-' || replace(program_id, 'agenda-2027-', '') || '-' || to_char(day, 'YYYYMMDD'),
  program_id, day,
  case when top_session then '09:00'::time else '08:30'::time end,
  '17:00'::time,
  'Centre de simulation SIMGHEF',
  'À préciser',
  jsonb_build_object(
    'ghef_medical', jsonb_build_object('total', case when top_session then 12 else 4 end, 'available', case when top_session then 12 else 4 end),
    'ghef_paramedical', jsonb_build_object('total', case when top_session then 12 else 9 end, 'available', case when top_session then 12 else 9 end),
    'external_medical', jsonb_build_object('total', 0, 'available', 0),
    'external_paramedical', jsonb_build_object('total', 0, 'available', 0)
  ),
  null
from agenda
on conflict (id) do update set
  program_id = excluded.program_id,
  date = excluded.date,
  start_time = excluded.start_time,
  end_time = excluded.end_time,
  site = excluded.site,
  room = excluded.room,
  seats = excluded.seats,
  updated_at = now();
