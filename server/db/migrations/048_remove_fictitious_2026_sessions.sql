-- Les anciennes sessions 2026 ne sont pas issues du programme public.
-- On conserve les sessions explicitement de test et toute session déjà utilisée
-- par une inscription, afin de préserver la recette et sa traçabilité.
delete from training_sessions session
where session.date >= date '2026-01-01'
  and session.date < date '2027-01-01'
  and session.id not like 'test-%'
  and not exists (select 1 from registrations where session_id = session.id);
