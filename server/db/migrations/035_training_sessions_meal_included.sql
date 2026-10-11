alter table training_sessions
  add column if not exists meal_included boolean;

comment on column training_sessions.meal_included is
  'true = repas compris, false = repas non compris, NULL = information non renseignée (notamment sessions historiques).';
