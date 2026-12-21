-- Remplace les anciennes dates de démonstration 2027 par le planning publié
-- depuis l'agenda GHEF. Les sessions explicitement créées pour les tests ne
-- sont pas concernées : seules ces deux anciennes sessions catalogue sont retirées.

delete from training_sessions
where id in (
  'competence-reanimation-cardio-pulmonaire-crac-2027-01-22',
  'detresses-vitales-adulte-2027-02-12'
);
