import { isParticipantAssignment } from '../trainerDocumentService.js';
export default function registerProgramRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    normalizeProgramRow,
    normalizeTrainingProgramPayload,
    upsertProgramWithSessions,
    normalizeActivityActor,
    appendActivityLog,
    requireAdminSessionContext,
    resolveAdminSessionFromRequest,
  } = deps;

  function serializeProgramForRequest(program, includeInternalAssignments) {
    if (includeInternalAssignments) {
      return program;
    }

    return {
      ...program,
      // Public catalog pages use flyer links, but not Jour J workflow,
      // questionnaire definitions, mail rules, or internal scenario sources.
      documentAssignments: (program.documentAssignments || []).filter(isParticipantAssignment),
      scenarioSources: [],
      questionnaireOverrides: {},
      questionnaireMailSettings: {
        sendPreTestCorrectionEmail: false,
        preTestCorrectionDeliveryTiming: 'after_completion',
        sendPostTestCorrectionEmail: false,
        postTestCorrectionDeliveryTiming: 'after_completion',
      },
      checkInJourneySteps: undefined,
      sessions: Array.isArray(program.sessions)
        ? program.sessions.map(({ trainerIds, trainers, ...session }) => session)
        : [],
    };
  }

  async function shouldIncludeInternalAssignments(req) {
    return typeof resolveAdminSessionFromRequest === 'function' && Boolean(await resolveAdminSessionFromRequest(req));
  }

  app.get(
    '/formations',
    asyncRoute(async (req, res) => {
      const includeInternalAssignments = await shouldIncludeInternalAssignments(req);
      const programsResult = await pool.query(`
        select *
        from training_programs
        where ($1::boolean or is_active = true)
        order by title asc
      `, [includeInternalAssignments]);

      const sessionsResult = await pool.query(`
        select
          sessions.id, sessions.program_id,
          to_char(sessions.date, 'YYYY-MM-DD') as date_as_text,
          to_char(sessions.end_date, 'YYYY-MM-DD') as end_date_as_text,
          to_char(sessions.start_time, 'HH24:MI') as start_time_as_text,
          to_char(sessions.end_time, 'HH24:MI') as end_time_as_text,
          sessions.site, sessions.room, sessions.meal_included, sessions.seats,
          coalesce(array_agg(assignments.user_id) filter (where assignments.user_id is not null), '{}') as trainer_ids,
          coalesce(jsonb_agg(jsonb_build_object('id', accounts.id, 'fullName', accounts.full_name, 'email', accounts.email)) filter (where accounts.id is not null), '[]'::jsonb) as trainers
        from training_sessions sessions
        left join training_session_trainers assignments on assignments.session_id = sessions.id
        left join user_accounts accounts on accounts.id = assignments.user_id
        group by sessions.id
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
          serializeProgramForRequest(
            normalizeProgramRow(program, sessionsByProgram.get(program.id) || []),
            includeInternalAssignments
          )
        ),
      });
    })
  );

  app.get(
    '/formations/:slug',
    asyncRoute(async (req, res) => {
      const includeInternalAssignments = await shouldIncludeInternalAssignments(req);
      const programResult = await pool.query(
        `
          select *
          from training_programs
          where slug = $1 and ($2::boolean or is_active = true)
          limit 1
        `,
        [req.params.slug, includeInternalAssignments]
      );

      if (programResult.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'formation_not_found' });
        return;
      }

      const program = programResult.rows[0];
      const sessionsResult = await pool.query(
        `
          select
            sessions.id, sessions.program_id,
            to_char(sessions.date, 'YYYY-MM-DD') as date_as_text,
          to_char(sessions.end_date, 'YYYY-MM-DD') as end_date_as_text,
            to_char(sessions.start_time, 'HH24:MI') as start_time_as_text,
            to_char(sessions.end_time, 'HH24:MI') as end_time_as_text,
            sessions.site, sessions.room, sessions.meal_included, sessions.seats,
            coalesce(array_agg(assignments.user_id) filter (where assignments.user_id is not null), '{}') as trainer_ids,
            coalesce(jsonb_agg(jsonb_build_object('id', accounts.id, 'fullName', accounts.full_name, 'email', accounts.email)) filter (where accounts.id is not null), '[]'::jsonb) as trainers
          from training_sessions sessions
          left join training_session_trainers assignments on assignments.session_id = sessions.id
          left join user_accounts accounts on accounts.id = assignments.user_id
          where sessions.program_id = $1
          group by sessions.id
          order by sessions.date asc, sessions.start_time asc
        `,
        [program.id]
      );

      res.json({
        ok: true,
        program: serializeProgramForRequest(normalizeProgramRow(program, sessionsResult.rows), includeInternalAssignments),
      });
    })
  );

  app.put(
    '/formations/:id',
    asyncRoute(async (req, res) => {
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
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
      if (!(await requireAdminSessionContext(req, res))) {
        return;
      }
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
