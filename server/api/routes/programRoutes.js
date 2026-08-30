export default function registerProgramRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    normalizeProgramRow,
    normalizeTrainingProgramPayload,
    upsertProgramWithSessions,
    normalizeActivityActor,
    appendActivityLog,
  } = deps;

  app.get(
    '/formations',
    asyncRoute(async (req, res) => {
      const programsResult = await pool.query(`
        select *
        from training_programs
        order by title asc
      `);

      const sessionsResult = await pool.query(`
        select
          id,
          program_id,
          to_char(date, 'YYYY-MM-DD') as date_as_text,
          to_char(start_time, 'HH24:MI') as start_time_as_text,
          to_char(end_time, 'HH24:MI') as end_time_as_text,
          site,
          room,
          seats
        from training_sessions
        order by date asc, start_time asc
      `);

      const sessionsByProgram = new Map();
      for (const session of sessionsResult.rows) {
        const current = sessionsByProgram.get(session.program_id) || [];
        current.push(session);
        sessionsByProgram.set(session.program_id, current);
      }

      res.json({
        ok: true,
        programs: programsResult.rows.map((program) =>
          normalizeProgramRow(program, sessionsByProgram.get(program.id) || [])
        ),
      });
    })
  );

  app.get(
    '/formations/:slug',
    asyncRoute(async (req, res) => {
      const programResult = await pool.query(
        `
          select *
          from training_programs
          where slug = $1
          limit 1
        `,
        [req.params.slug]
      );

      if (programResult.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'formation_not_found' });
        return;
      }

      const program = programResult.rows[0];
      const sessionsResult = await pool.query(
        `
          select
            id,
            program_id,
            to_char(date, 'YYYY-MM-DD') as date_as_text,
            to_char(start_time, 'HH24:MI') as start_time_as_text,
            to_char(end_time, 'HH24:MI') as end_time_as_text,
            site,
            room,
            seats
          from training_sessions
          where program_id = $1
          order by date asc, start_time asc
        `,
        [program.id]
      );

      res.json({ ok: true, program: normalizeProgramRow(program, sessionsResult.rows) });
    })
  );

  app.put(
    '/formations/:id',
    asyncRoute(async (req, res) => {
      const payload = normalizeTrainingProgramPayload(req.body);

      if (!payload || payload.id !== req.params.id) {
        res.status(400).json({
          ok: false,
          error: 'invalid_program_payload',
          message: 'La fiche de formation est incomplete ou incoherente.',
        });
        return;
      }

      const client = await pool.connect();

      try {
        await client.query('begin');
        const program = await upsertProgramWithSessions(client, payload, { transactionStarted: true });
        await client.query('commit');

        const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey: 'training_program_saved',
          targetType: 'training_program',
          targetId: program.id,
          targetLabel: program.title,
          details: {
            sessionCount: Array.isArray(program.sessions) ? program.sessions.length : 0,
            category: program.category,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        res.json({
          ok: true,
          program,
          message: 'Fiche de formation enregistree sur le serveur.',
        });
      } catch (error) {
        await client.query('rollback');

        if (error.code === '23505') {
          res.status(409).json({
            ok: false,
            error: 'program_conflict',
            message: 'Une autre fiche utilise deja cet identifiant ou ce slug.',
          });
          return;
        }

        if (error.code === '22007') {
          res.status(400).json({
            ok: false,
            error: 'invalid_program_schedule',
            message: 'Une date ou un horaire de session est invalide.',
          });
          return;
        }

        throw error;
      } finally {
        client.release();
      }
    })
  );

  app.delete(
    '/formations/:id',
    asyncRoute(async (req, res) => {
      const result = await pool.query(
        `
          delete from training_programs
          where id = $1
          returning id, title
        `,
        [req.params.id]
      );

      if (result.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'formation_not_found',
          message: 'Fiche de formation introuvable.',
        });
        return;
      }

      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'training_program_deleted',
        targetType: 'training_program',
        targetId: result.rows[0].id,
        targetLabel: result.rows[0].title ?? 'Fiche de formation',
        details: {},
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({ ok: true });
    })
  );
}
