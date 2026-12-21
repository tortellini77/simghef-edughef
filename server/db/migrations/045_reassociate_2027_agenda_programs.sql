-- Les sessions 2027 étaient initialement publiées sous des fiches minimales.
-- Elles sont rattachées aux fiches catalogue existantes correspondantes afin
-- d'éviter les doublons dans le catalogue public et le back-office.

update training_sessions
set program_id = case program_id
  when 'agenda-2027-acr-adulte' then 'competence-reanimation-cardio-pulmonaire-crac'
  when 'agenda-2027-detresses-adulte' then 'detresses-vitales-adulte'
  when 'agenda-2027-dv-soins-critiques' then 'situations-urgence-soins-critiques'
  else program_id
end
where program_id in (
  'agenda-2027-acr-adulte',
  'agenda-2027-detresses-adulte',
  'agenda-2027-dv-soins-critiques'
);

delete from training_programs
where id in (
  'agenda-2027-acr-adulte',
  'agenda-2027-detresses-adulte',
  'agenda-2027-dv-soins-critiques'
);
