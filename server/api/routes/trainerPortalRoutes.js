function toTrainerMissionDto(row, getTrainerMissionState) {
  const asText = (value) => (typeof value === 'string' ? value : '');
  return {
    sessionId: asText(row.session_id),
    program: row.program_id ? { id: asText(row.program_id), title: asText(row.program_title) } : null,
    date: asText(row.date_as_text),
    startTime: asText(row.start_time_as_text),
    endTime: asText(row.end_time_as_text),
    site: asText(row.site),
    room: asText(row.room),
    location: asText(row.program_location),
    mealIncluded: typeof row.meal_included === 'boolean' ? row.meal_included : null,
    state: getTrainerMissionState({
      date: row.date_as_text,
      startTime: row.start_time_as_text,
      endTime: row.end_time_as_text,
    }),
  };
}

export default function registerTrainerPortalRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    requireTrainerUserSessionContext,
    requireAssignedTrainerSessionContext,
    getTrainerMissionState,
  } = deps;

  app.get(
    '/trainer/missions',
    asyncRoute(async (req, res) => {
      const userContext = await requireTrainerUserSessionContext(req, res);
      if (!userContext) {
        return;
      }

      const result = await pool.query(
        `
          select
            sessions.id as session_id,
            programs.id as program_id,
            programs.title as program_title,
            programs.location as program_location,
            to_char(sessions.date, 'YYYY-MM-DD') as date_as_text,
            to_char(sessions.start_time, 'HH24:MI') as start_time_as_text,
            to_char(sessions.end_time, 'HH24:MI') as end_time_as_text,
            sessions.site,
            sessions.room,
            sessions.meal_included
          from training_session_trainers assignments
          inner join user_accounts trainer
            on trainer.id = assignments.user_id
            and trainer.account_role = 'trainer'
          inner join training_sessions sessions on sessions.id = assignments.session_id
          left join training_programs programs on programs.id = sessions.program_id
          where assignments.user_id = $1
          order by sessions.date asc, sessions.start_time asc, sessions.id asc
        `,
        [userContext.session.userId]
      );

      res.json({ ok: true, missions: result.rows.map((row) => toTrainerMissionDto(row, getTrainerMissionState)) });
    })
  );

  app.get(
    '/trainer/missions/:sessionId',
    asyncRoute(async (req, res) => {
      const userContext = await requireTrainerUserSessionContext(req, res);
      if (!userContext) {
        return;
      }

      const access = await requireAssignedTrainerSessionContext(req, res, req.params.sessionId, userContext);
      if (!access) {
        return;
      }

      const result = await pool.query(
        `
          select
            sessions.id as session_id,
            programs.id as program_id,
            programs.title as program_title,
            programs.location as program_location,
            to_char(sessions.date, 'YYYY-MM-DD') as date_as_text,
            to_char(sessions.start_time, 'HH24:MI') as start_time_as_text,
            to_char(sessions.end_time, 'HH24:MI') as end_time_as_text,
            sessions.site,
            sessions.room,
            sessions.meal_included
          from training_sessions sessions
          left join training_programs programs on programs.id = sessions.program_id
          where sessions.id = $1
            and exists (
              select 1
              from training_session_trainers assignments
              inner join user_accounts trainer
                on trainer.id = assignments.user_id
                and trainer.account_role = 'trainer'
              where assignments.session_id = sessions.id
                and assignments.user_id = $2
            )
          limit 1
        `,
        [req.params.sessionId, userContext.session.userId]
      );

      if (result.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'mission_not_found', message: 'Mission introuvable.' });
        return;
      }

      res.json({ ok: true, mission: toTrainerMissionDto(result.rows[0], getTrainerMissionState) });
    })
  );
}