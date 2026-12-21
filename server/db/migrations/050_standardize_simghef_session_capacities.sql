-- Les capacités SIMGHEF sont partagées selon la discipline, indépendamment
-- de l'origine GHEF / hors GHEF. Les formations TOP partagent un quota unique.
-- Les indisponibilités déjà saisies sont conservées afin de ne pas rouvrir une
-- place déjà occupée ou bloquée dans une session existante.

with current_occupancy as (
  select
    session.id,
    greatest(
      0,
      coalesce((session.seats->'ghef_medical'->>'total')::integer, 0)
        - coalesce((session.seats->'ghef_medical'->>'available')::integer, 0)
    ) + greatest(
      0,
      coalesce((session.seats->'external_medical'->>'total')::integer, 0)
        - coalesce((session.seats->'external_medical'->>'available')::integer, 0)
    ) as medical_occupied,
    greatest(
      0,
      coalesce((session.seats->'ghef_paramedical'->>'total')::integer, 0)
        - coalesce((session.seats->'ghef_paramedical'->>'available')::integer, 0)
    ) + greatest(
      0,
      coalesce((session.seats->'external_paramedical'->>'total')::integer, 0)
        - coalesce((session.seats->'external_paramedical'->>'available')::integer, 0)
    ) as paramedical_occupied,
    case
      when program.title ~* 't[.]?o[.]?p[.]?' or program.title ilike '%optimisation du potentiel%'
        then true
      else false
    end as is_top
  from training_sessions session
  join training_programs program on program.id = session.program_id
  where coalesce(program.site_variant, 'simghef') = 'simghef'
)
update training_sessions session
set seats = case
  when occupancy.is_top then jsonb_build_object(
    'capacityMode', 'top_13_shared',
    'ghef_medical', jsonb_build_object('total', 13, 'available', greatest(0, 13 - occupancy.medical_occupied - occupancy.paramedical_occupied)),
    'ghef_paramedical', jsonb_build_object('total', 13, 'available', greatest(0, 13 - occupancy.medical_occupied - occupancy.paramedical_occupied)),
    'external_medical', jsonb_build_object('total', 13, 'available', greatest(0, 13 - occupancy.medical_occupied - occupancy.paramedical_occupied)),
    'external_paramedical', jsonb_build_object('total', 13, 'available', greatest(0, 13 - occupancy.medical_occupied - occupancy.paramedical_occupied))
  )
  else jsonb_build_object(
    'capacityMode', 'standard_13_split',
    'ghef_medical', jsonb_build_object('total', 4, 'available', greatest(0, 4 - occupancy.medical_occupied)),
    'external_medical', jsonb_build_object('total', 4, 'available', greatest(0, 4 - occupancy.medical_occupied)),
    'ghef_paramedical', jsonb_build_object('total', 9, 'available', greatest(0, 9 - occupancy.paramedical_occupied)),
    'external_paramedical', jsonb_build_object('total', 9, 'available', greatest(0, 9 - occupancy.paramedical_occupied))
  )
end,
updated_at = now()
from current_occupancy occupancy
where session.id = occupancy.id;

update training_programs
set participant_max = 13,
    updated_at = now()
where coalesce(site_variant, 'simghef') = 'simghef';
