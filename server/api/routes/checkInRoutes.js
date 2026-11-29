import { questionnaireDefinitionSignature } from '../questionnaireDefinitionSignature.js';
import crypto from 'node:crypto';
import express from 'express';
import { decodeUploadFileName, isAllowedUploadMimeType, normalizeUploadMimeType } from '../uploadSecurity.js';

const LIVE_MEDIA_STREAM_PING_INTERVAL_MS = 20_000;
const liveMediaSubscribers = new Map();

function asTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeLiveMediaType(value) {
  return value === 'pdf' || value === 'image' || value === 'video' || value === 'document' || value === 'link'
    ? value
    : 'document';
}

function normalizeLiveMediaAudienceMode(value) {
  return value === 'discipline' || value === 'participant' || value === 'all' ? value : 'all';
}

function normalizeLiveMediaAudience(value) {
  const candidate = value && typeof value === 'object' ? value : {};
  const mode = normalizeLiveMediaAudienceMode(candidate.mode);
  const discipline = candidate.discipline === 'medical' || candidate.discipline === 'paramedical' ? candidate.discipline : null;
  const participantEmail = asTrimmedString(candidate.participantEmail).toLowerCase() || null;
  const participantLabel = asTrimmedString(candidate.participantLabel) || null;
  const participantEmails = Array.isArray(candidate.participantEmails)
    ? candidate.participantEmails.map((item) => asTrimmedString(item).toLowerCase()).filter(Boolean)
    : participantEmail
      ? [participantEmail]
      : [];
  const participantLabels = Array.isArray(candidate.participantLabels)
    ? candidate.participantLabels.map((item) => asTrimmedString(item)).filter(Boolean)
    : participantLabel
      ? [participantLabel]
      : [];

  if (mode === 'discipline') {
    return {
      mode,
      discipline: discipline || 'paramedical',
      participantEmail: null,
      participantLabel: null,
      participantEmails: [],
      participantLabels: [],
    };
  }

  if (mode === 'participant') {
    return {
      mode,
      discipline: null,
      participantEmail: participantEmails[0] || null,
      participantLabel: participantLabels[0] || null,
      participantEmails,
      participantLabels,
    };
  }

  return {
    mode: 'all',
    discipline: null,
    participantEmail: null,
    participantLabel: null,
    participantEmails: [],
    participantLabels: [],
  };
}

function buildUploadedAssetUrl(assetId) {
  return assetId ? `/api/uploads/${encodeURIComponent(assetId)}` : undefined;
}

function normalizeLiveMediaRow(row) {
  if (!row) {
    return null;
  }

  const assetUrl = buildUploadedAssetUrl(asTrimmedString(row.uploaded_asset_id));
  const participantEmail = asTrimmedString(row.audience_participant_email) || undefined;
  const participantLabel = asTrimmedString(row.audience_participant_label) || undefined;
  const participantEmails = Array.isArray(row.audience_participant_emails)
    ? row.audience_participant_emails.map((item) => asTrimmedString(item)).filter(Boolean)
    : participantEmail
      ? [participantEmail]
      : [];
  const participantLabels = Array.isArray(row.audience_participant_labels)
    ? row.audience_participant_labels.map((item) => asTrimmedString(item)).filter(Boolean)
    : participantLabel
      ? [participantLabel]
      : [];

  return {
    id: asTrimmedString(row.id),
    sessionId: asTrimmedString(row.session_id),
    title: asTrimmedString(row.title),
    mediaType: normalizeLiveMediaType(row.media_type),
    audience: {
      mode: normalizeLiveMediaAudienceMode(row.audience_mode),
      discipline: row.audience_discipline === 'medical' || row.audience_discipline === 'paramedical' ? row.audience_discipline : undefined,
      participantEmail,
      participantLabel,
      participantEmails,
      participantLabels,
    },
    uploadedAssetId: asTrimmedString(row.uploaded_asset_id) || undefined,
    assetUrl,
    sourceUrl: asTrimmedString(row.source_url) || assetUrl,
    mimeType: asTrimmedString(row.mime_type) || undefined,
    fileName: asTrimmedString(row.file_name) || undefined,
    isActive: row.is_active === true,
    updatedByRole: asTrimmedString(row.updated_by_role) || undefined,
    updatedByLabel: asTrimmedString(row.updated_by_label) || undefined,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date(row.created_at).toISOString(),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date(row.updated_at).toISOString(),
  };
}

function normalizeTrainerAttendanceRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: asTrimmedString(row.id),
    sessionId: asTrimmedString(row.session_id),
    firstName: asTrimmedString(row.first_name),
    lastName: asTrimmedString(row.last_name),
    signatureDataUrl: asTrimmedString(row.signature_data_url),
    sortOrder: Number.isFinite(row.sort_order) ? Number(row.sort_order) : 0,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date(row.created_at).toISOString(),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date(row.updated_at).toISOString(),
  };
}

function normalizeSessionCandidateRosterRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: asTrimmedString(row.id),
    sessionId: asTrimmedString(row.session_id),
    firstName: asTrimmedString(row.first_name),
    lastName: asTrimmedString(row.last_name),
    role: asTrimmedString(row.role),
    site: asTrimmedString(row.site),
    service: asTrimmedString(row.service),
    sourceFileName: asTrimmedString(row.source_file_name) || undefined,
    sortOrder: Number.isFinite(row.sort_order) ? Number(row.sort_order) : 0,
    createdAt: typeof row.created_at === 'string' ? row.created_at : new Date(row.created_at).toISOString(),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : new Date(row.updated_at).toISOString(),
  };
}

function normalizeSessionCandidateRosterDedupeValue(value) {
  return asTrimmedString(value)
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function buildSessionCandidateRosterDedupeKey(entry) {
  return [
    normalizeSessionCandidateRosterDedupeValue(entry.lastName),
    normalizeSessionCandidateRosterDedupeValue(entry.firstName),
    normalizeSessionCandidateRosterDedupeValue(entry.role),
    normalizeSessionCandidateRosterDedupeValue(entry.site),
    normalizeSessionCandidateRosterDedupeValue(entry.service),
  ].join('|');
}

async function loadActiveLiveMedia(pool, sessionId) {
  const normalizedSessionId = asTrimmedString(sessionId);

  if (!normalizedSessionId) {
    return null;
  }

  const result = await pool.query(
    `
      select *
      from check_in_live_media
      where session_id = $1
        and is_active = true
      limit 1
    `,
    [normalizedSessionId]
  );

  return result.rowCount > 0 ? normalizeLiveMediaRow(result.rows[0]) : null;
}

function sendLiveMediaEvent(response, media) {
  response.write(`data: ${JSON.stringify({ ok: true, media })}\n\n`);
}

function broadcastLiveMedia(sessionId, media) {
  const subscribers = liveMediaSubscribers.get(sessionId);
  if (!subscribers || subscribers.size === 0) {
    return;
  }

  subscribers.forEach((response) => {
    try {
      sendLiveMediaEvent(response, media);
    } catch (error) {
      console.error('check_in_live_media_stream_write_error', error);
      subscribers.delete(response);
    }
  });

  if (subscribers.size === 0) {
    liveMediaSubscribers.delete(sessionId);
  }
}

export default function registerCheckInRoutes(app, deps) {
  const {
    asyncRoute,
    pool,
    normalizeCheckInDraftRow,
    validateCheckInDraftPayload,
    normalizeCheckInDraftPayload,
    normalizeCheckInRow,
    isCheckInJourneyComplete,
    appendActivityLog,
    normalizeActivityActor,
    ACTIVITY_LOG_ACTOR_ROLES,
    validateCheckInPayload,
    normalizeCheckInSessionStatusRow,
    archiveSessionGeneratedDocuments,
    buildSessionGeneratedDocumentsZip,
    generateSessionClosureArtifacts,
    generateCheckInClosureArtifacts,
    loadSessionGeneratedDocuments,
    requireAdminSessionContext,
    requireTrainerOrAdminSessionContext,
    requireAssignedTrainerSessionContext,
    resolveUserSessionFromRequest,
    formatCheckInMissingItemLabel,
    getCheckInClosureState,
    loadGlobalAdminTemplates,
    persistUploadedAsset,
    purgeArchivedSessionGeneratedDocuments,
    createOrRefreshFollowUpCampaignsForSession,
    disablePendingFollowUpCampaignsForSession,
    fetchProgramWithSessions,
    queuePreTestCorrectionMailIfNeeded,
    queuePostTestCorrectionMailIfNeeded,
  } = deps;

  async function requireTrainerAttendanceAccess(req, res, sessionId) {
    const userContext = await resolveUserSessionFromRequest(req);
    if (userContext) {
      return requireAssignedTrainerSessionContext(req, res, sessionId, userContext);
    }

    // Le compte Jour J partagé est préservé dans ce lot : il ne représente pas
    // une identité individuelle et ne peut donc pas être rapproché d'une affectation.
    return requireTrainerOrAdminSessionContext(req, res);
  }

  app.get(
    '/check-in-trainer-attendance/:sessionId',
    asyncRoute(async (req, res) => {
      const sessionId = asTrimmedString(req.params.sessionId);
      if (!(await requireTrainerAttendanceAccess(req, res, sessionId))) {
        return;
      }
      if (!sessionId) {
        res.status(400).json({
          ok: false,
          error: 'session_id_missing',
          message: 'La session Jour J est obligatoire.',
        });
        return;
      }

      const result = await pool.query(
        `
          select *
          from check_in_trainer_attendance
          where session_id = $1
          order by sort_order asc, created_at asc
        `,
        [sessionId]
      );

      res.json({
        ok: true,
        records: result.rows.map(normalizeTrainerAttendanceRow).filter(Boolean),
      });
    })
  );

  app.put(
    '/check-in-trainer-attendance/:sessionId',
    asyncRoute(async (req, res) => {
      const sessionId = asTrimmedString(req.params.sessionId);
      if (!(await requireTrainerAttendanceAccess(req, res, sessionId))) {
        return;
      }
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

      if (!sessionId) {
        res.status(400).json({
          ok: false,
          error: 'session_id_missing',
          message: 'La session Jour J est obligatoire.',
        });
        return;
      }

      const seenCandidateKeys = new Set();
      const normalizedEntries = entries
        .map((entry, index) => {
          const candidate = entry && typeof entry === 'object' ? entry : {};
          return {
            id: asTrimmedString(candidate.id) || crypto.randomUUID(),
            firstName: asTrimmedString(candidate.firstName),
            lastName: asTrimmedString(candidate.lastName),
            signatureDataUrl: asTrimmedString(candidate.signatureDataUrl),
            sortOrder:
              typeof candidate.sortOrder === 'number' && Number.isFinite(candidate.sortOrder)
                ? Math.max(0, Math.round(candidate.sortOrder))
                : index,
          };
        })
        .filter((entry) => entry.firstName && entry.lastName && entry.signatureDataUrl);

      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query(
          `
            delete from check_in_trainer_attendance
            where session_id = $1
          `,
          [sessionId]
        );

        for (const entry of normalizedEntries) {
          await client.query(
            `
              insert into check_in_trainer_attendance (
                id,
                session_id,
                first_name,
                last_name,
                signature_data_url,
                sort_order
              )
              values ($1, $2, $3, $4, $5, $6)
            `,
            [
              entry.id,
              sessionId,
              entry.firstName,
              entry.lastName,
              entry.signatureDataUrl,
              entry.sortOrder,
            ]
          );
        }

        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }

      const result = await pool.query(
        `
          select *
          from check_in_trainer_attendance
          where session_id = $1
          order by sort_order asc, created_at asc
        `,
        [sessionId]
      );

      res.json({
        ok: true,
        records: result.rows.map(normalizeTrainerAttendanceRow).filter(Boolean),
        message: 'Émargement formateurs enregistré pour la session.',
      });
    })
  );

  app.get(
    '/check-in-session-candidate-roster/:sessionId',
    asyncRoute(async (req, res) => {
      const sessionId = asTrimmedString(req.params.sessionId);
      if (!sessionId) {
        res.status(400).json({
          ok: false,
          error: 'session_id_missing',
          message: 'La session Jour J est obligatoire.',
        });
        return;
      }

      const result = await pool.query(
        `
          select *
          from check_in_session_candidate_roster
          where session_id = $1
          order by sort_order asc, created_at asc
        `,
        [sessionId]
      );

      res.json({
        ok: true,
        records: result.rows.map(normalizeSessionCandidateRosterRow).filter(Boolean),
      });
    })
  );

  app.put(
    '/check-in-session-candidate-roster/:sessionId',
    asyncRoute(async (req, res) => {
      if (!(await requireTrainerOrAdminSessionContext(req, res))) {
        return;
      }

      const sessionId = asTrimmedString(req.params.sessionId);
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

      if (!sessionId) {
        res.status(400).json({
          ok: false,
          error: 'session_id_missing',
          message: 'La session Jour J est obligatoire.',
        });
        return;
      }

      const normalizedEntries = entries
        .map((entry, index) => {
          const candidate = entry && typeof entry === 'object' ? entry : {};
          return {
            id: asTrimmedString(candidate.id) || crypto.randomUUID(),
            firstName: asTrimmedString(candidate.firstName),
            lastName: asTrimmedString(candidate.lastName),
            role: asTrimmedString(candidate.role),
            site: asTrimmedString(candidate.site),
            service: asTrimmedString(candidate.service),
            sourceFileName: asTrimmedString(candidate.sourceFileName) || null,
            sortOrder:
              typeof candidate.sortOrder === 'number' && Number.isFinite(candidate.sortOrder)
                ? Math.max(0, Math.round(candidate.sortOrder))
                : index,
          };
        })
        .filter(
          (entry) => entry.firstName || entry.lastName || entry.role || entry.site || entry.service
        )
        .filter((entry) => entry.firstName || entry.lastName)
        .filter((entry) => {
          const dedupeKey = buildSessionCandidateRosterDedupeKey(entry);
          if (seenCandidateKeys.has(dedupeKey)) {
            return false;
          }

          seenCandidateKeys.add(dedupeKey);
          return true;
        });

      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query(
          `
            delete from check_in_session_candidate_roster
            where session_id = $1
          `,
          [sessionId]
        );

        for (const entry of normalizedEntries) {
          await client.query(
            `
              insert into check_in_session_candidate_roster (
                id,
                session_id,
                first_name,
                last_name,
                role,
                site,
                service,
                source_file_name,
                sort_order
              )
              values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `,
            [
              entry.id,
              sessionId,
              entry.firstName,
              entry.lastName,
              entry.role,
              entry.site,
              entry.service,
              entry.sourceFileName,
              entry.sortOrder,
            ]
          );
        }

        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }

      const result = await pool.query(
        `
          select *
          from check_in_session_candidate_roster
          where session_id = $1
          order by sort_order asc, created_at asc
        `,
        [sessionId]
      );

      res.json({
        ok: true,
        records: result.rows.map(normalizeSessionCandidateRosterRow).filter(Boolean),
        message:
          normalizedEntries.length > 0
            ? 'Liste candidats enregistrée pour la session.'
            : 'Liste candidats importée supprimée pour la session.',
      });
    })
  );

  app.get(
    '/check-in-live-media/stream/:sessionId',
    asyncRoute(async (req, res) => {
      const sessionId = asTrimmedString(req.params.sessionId);

      if (!sessionId) {
        res.status(400).json({
          ok: false,
          error: 'session_id_missing',
          message: 'La session Jour J est obligatoire.',
        });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }

      const activeMedia = await loadActiveLiveMedia(pool, sessionId);
      sendLiveMediaEvent(res, activeMedia);

      const subscribers = liveMediaSubscribers.get(sessionId) ?? new Set();
      subscribers.add(res);
      liveMediaSubscribers.set(sessionId, subscribers);

      const pingIntervalId = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch (error) {
          console.error('check_in_live_media_stream_ping_error', error);
          clearInterval(pingIntervalId);
        }
      }, LIVE_MEDIA_STREAM_PING_INTERVAL_MS);

      req.on('close', () => {
        clearInterval(pingIntervalId);
        const currentSubscribers = liveMediaSubscribers.get(sessionId);
        currentSubscribers?.delete(res);
        if (currentSubscribers && currentSubscribers.size === 0) {
          liveMediaSubscribers.delete(sessionId);
        }
      });
    })
  );

  app.get(
    '/check-in-live-media/:sessionId',
    asyncRoute(async (req, res) => {
      const media = await loadActiveLiveMedia(pool, req.params.sessionId);
      res.json({ ok: true, media });
    })
  );

  app.post(
    '/check-in-live-media/upload',
    express.raw({ type: '*/*', limit: '25mb' }),
    asyncRoute(async (req, res) => {
      const accessContext = await requireTrainerOrAdminSessionContext(req, res);
      if (!accessContext) {
        return;
      }

      const binaryData = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
      if (binaryData.length === 0) {
        res.status(400).json({
          ok: false,
          error: 'uploaded_asset_empty',
          message: 'Le fichier sélectionné est vide ou illisible.',
        });
        return;
      }

      const fileName = decodeUploadFileName(req.headers['x-upload-filename']);
      const mimeType = normalizeUploadMimeType(req.headers['content-type']) || 'application/octet-stream';
      if (!isAllowedUploadMimeType(mimeType)) {
        res.status(415).json({ ok: false, error: 'unsupported_media_type', message: 'Ce type de fichier n’est pas autorisé.' });
        return;
      }
      const assetId = crypto.randomUUID();

      await pool.query(
        `
          insert into uploaded_assets (
            id,
            storage_kind,
            file_name,
            mime_type,
            size_bytes,
            binary_data
          )
          values ($1, 'live_media_source', $2, $3, $4, $5)
        `,
        [assetId, fileName, mimeType, binaryData.length, binaryData]
      );

      res.status(201).json({
        ok: true,
        asset: {
          assetId,
          url: buildUploadedAssetUrl(assetId),
          fileName,
          mimeType,
          size: binaryData.length,
        },
      });
    })
  );

  app.post(
    '/check-in-live-media',
    asyncRoute(async (req, res) => {
      const accessContext = await requireTrainerOrAdminSessionContext(req, res);
      if (!accessContext) {
        return;
      }

      const sessionId = asTrimmedString(req.body?.sessionId);
      const title = asTrimmedString(req.body?.title);
      const mediaType = normalizeLiveMediaType(req.body?.mediaType);
      const audience = normalizeLiveMediaAudience(req.body?.audience);
      const rawSourceUrl = asTrimmedString(req.body?.sourceUrl);
      const sourceFileCandidate =
        typeof req.body?.sourceFile === 'object' && req.body.sourceFile !== null
          ? {
              assetId: asTrimmedString(req.body.sourceFile.assetId) || undefined,
              url: asTrimmedString(req.body.sourceFile.url),
              fileName: asTrimmedString(req.body.sourceFile.fileName),
              mimeType: asTrimmedString(req.body.sourceFile.mimeType) || undefined,
              size:
                typeof req.body.sourceFile.size === 'number' && Number.isFinite(req.body.sourceFile.size)
                  ? req.body.sourceFile.size
                  : undefined,
            }
          : null;

      if (!sessionId || !title || (!rawSourceUrl && !sourceFileCandidate?.url)) {
        res.status(400).json({
          ok: false,
          error: 'invalid_live_media_payload',
          message: 'Merci de renseigner une session, un titre et un support à diffuser.',
        });
        return;
      }

      if (audience.mode === 'participant' && audience.participantEmails.length === 0) {
        res.status(400).json({
          ok: false,
          error: 'live_media_audience_missing',
          message: 'Choisissez au moins un candidat ciblé avant de diffuser ce support.',
        });
        return;
      }

      const persistedSourceFile = sourceFileCandidate ? await persistUploadedAsset(pool, sourceFileCandidate) : null;
      const uploadedAssetId = asTrimmedString(persistedSourceFile?.assetId) || null;
      const assetUrl = asTrimmedString(persistedSourceFile?.url) || buildUploadedAssetUrl(uploadedAssetId);
      const sourceUrl = rawSourceUrl || assetUrl || null;

      if (!sourceUrl && !uploadedAssetId) {
        res.status(400).json({
          ok: false,
          error: 'live_media_source_missing',
          message: 'Le support sélectionné ne peut pas être diffusé pour le moment.',
        });
        return;
      }

      const liveMediaId = crypto.randomUUID();
      const result = await pool.query(
        `
          insert into check_in_live_media (
            id,
            session_id,
            title,
            media_type,
            uploaded_asset_id,
            source_url,
            mime_type,
            file_name,
            audience_mode,
            audience_discipline,
            audience_participant_email,
            audience_participant_label,
            audience_participant_emails,
            audience_participant_labels,
            is_active,
            updated_by_role,
            updated_by_label
          )
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::jsonb, true, $15, $16)
          on conflict (session_id) do update
          set
            id = excluded.id,
            title = excluded.title,
            media_type = excluded.media_type,
            uploaded_asset_id = excluded.uploaded_asset_id,
            source_url = excluded.source_url,
            mime_type = excluded.mime_type,
            file_name = excluded.file_name,
            audience_mode = excluded.audience_mode,
            audience_discipline = excluded.audience_discipline,
            audience_participant_email = excluded.audience_participant_email,
            audience_participant_label = excluded.audience_participant_label,
            audience_participant_emails = excluded.audience_participant_emails,
            audience_participant_labels = excluded.audience_participant_labels,
            is_active = true,
            updated_by_role = excluded.updated_by_role,
            updated_by_label = excluded.updated_by_label,
            updated_at = now()
          returning *
        `,
        [
          liveMediaId,
          sessionId,
          title,
          mediaType,
          uploadedAssetId,
          sourceUrl,
          asTrimmedString(persistedSourceFile?.mimeType) || asTrimmedString(req.body?.mimeType) || null,
          asTrimmedString(persistedSourceFile?.fileName) || asTrimmedString(req.body?.fileName) || null,
          audience.mode,
          audience.discipline,
          audience.participantEmail,
          audience.participantLabel,
          JSON.stringify(audience.participantEmails),
          JSON.stringify(audience.participantLabels),
          accessContext.accessKind === 'admin' ? accessContext.session.role : 'system',
          accessContext.session.username || accessContext.session.displayName || 'Tablette formateur',
        ]
      );

      const media = normalizeLiveMediaRow(result.rows[0]);
      broadcastLiveMedia(sessionId, media);

      res.status(201).json({
        ok: true,
        media,
        message: 'Support diffusé sur les tablettes candidates.',
      });
    })
  );

  app.post(
    '/check-in-live-media/:sessionId/clear',
    asyncRoute(async (req, res) => {
      const accessContext = await requireTrainerOrAdminSessionContext(req, res);
      if (!accessContext) {
        return;
      }

      const sessionId = asTrimmedString(req.params.sessionId);
      if (!sessionId) {
        res.status(400).json({
          ok: false,
          error: 'session_id_missing',
          message: 'La session Jour J est obligatoire.',
        });
        return;
      }

      await pool.query(
        `
          update check_in_live_media
          set
            is_active = false,
            updated_by_role = $2,
            updated_by_label = $3,
            updated_at = now()
          where session_id = $1
        `,
        [
          sessionId,
          accessContext.accessKind === 'admin' ? accessContext.session.role : 'system',
          accessContext.session.username || accessContext.session.displayName || 'Tablette formateur',
        ]
      );

      broadcastLiveMedia(sessionId, null);

      res.json({
        ok: true,
        media: null,
        message: 'Support retiré des tablettes candidates.',
      });
    })
  );

  app.get(
    '/check-in-drafts/:draftId',
    asyncRoute(async (req, res) => {
      const result = await pool.query(
        `
          select draft_id, session_id, participant_email, payload, created_at, updated_at
          from check_in_drafts
          where draft_id = $1
          limit 1
        `,
        [req.params.draftId]
      );

      if (result.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'check_in_draft_not_found',
          message: 'Brouillon Jour J introuvable.',
        });
        return;
      }

      res.json({
        ok: true,
        draft: normalizeCheckInDraftRow(result.rows[0]),
      });
    })
  );

  app.put(
    '/check-in-drafts/:draftId',
    asyncRoute(async (req, res) => {
      const validationError = validateCheckInDraftPayload(req.body);

      if (validationError) {
        res.status(400).json({ ok: false, error: validationError, message: 'Brouillon Jour J invalide.' });
        return;
      }

      const normalizedDraft = normalizeCheckInDraftPayload(req.body);

      if (!normalizedDraft || normalizedDraft.draftId !== req.params.draftId) {
        res.status(400).json({
          ok: false,
          error: 'draft_id_mismatch',
          message: 'Le brouillon Jour J ne correspond pas a la demande.',
        });
        return;
      }

      const result = await pool.query(
        `
          insert into check_in_drafts (
            draft_id,
            session_id,
            participant_email,
            payload
          )
          values ($1, $2, $3, $4::jsonb)
          on conflict (draft_id) do update
          set
            session_id = excluded.session_id,
            participant_email = excluded.participant_email,
            payload = excluded.payload
          returning draft_id, session_id, participant_email, payload, created_at, updated_at
        `,
        [
          normalizedDraft.draftId,
          normalizedDraft.sessionId,
          normalizedDraft.email,
          JSON.stringify(normalizedDraft),
        ]
      );

      res.json({
        ok: true,
        draft: normalizeCheckInDraftRow(result.rows[0]),
        message: 'Brouillon Jour J synchronise sur le serveur.',
      });
    })
  );

  app.delete(
    '/check-in-drafts/:draftId',
    asyncRoute(async (req, res) => {
      const result = await pool.query(
        `
          delete from check_in_drafts
          where draft_id = $1
          returning draft_id
        `,
        [req.params.draftId]
      );

      if (result.rowCount === 0) {
        res.status(404).json({
          ok: false,
          error: 'check_in_draft_not_found',
          message: 'Brouillon Jour J introuvable.',
        });
        return;
      }

      res.json({
        ok: true,
        message: 'Brouillon Jour J supprime du serveur.',
      });
    })
  );

  app.get(
    '/check-ins',
    asyncRoute(async (req, res) => {
      let result = await pool.query(`
        select *
        from check_in_records
        order by submitted_at desc
      `);

      let autoCompletedCount = 0;

      for (const row of result.rows) {
        const normalized = normalizeCheckInRow(row);
        if (!normalized.checkedOutAt && isCheckInJourneyComplete(normalized)) {
          const updateResult = await pool.query(
            `
              update check_in_records
              set
                checked_out_at = now(),
                checked_out_by_role = 'system',
                checked_out_by_label = 'Automatisation Jour J'
              where id = $1 and checked_out_at is null
              returning *
            `,
            [normalized.id]
          );

          if (updateResult.rowCount > 0) {
            autoCompletedCount += 1;
            void appendActivityLog(pool, {
              actorRole: 'system',
              actorLabel: 'Automatisation Jour J',
              actionKey: 'check_in_checked_out',
              targetType: 'check_in',
              targetId: normalized.id,
              targetLabel: `${normalized.firstName} ${normalized.lastName}`.trim() || normalized.email || normalized.id,
              details: {
                sessionId: normalized.sessionId,
                automatic: true,
                source: 'fetch_check_ins',
              },
            }).catch((activityError) => console.error('activity_log_error', activityError));
          }
        }
      }

      if (autoCompletedCount > 0) {
        result = await pool.query(`
          select *
          from check_in_records
          order by submitted_at desc
        `);
      }

      res.json({ ok: true, checkIns: result.rows.map(normalizeCheckInRow) });
    })
  );

  app.get(
    '/check-in-session-statuses',
    asyncRoute(async (req, res) => {
      const result = await pool.query(`
        select *
        from check_in_session_statuses
        order by completed_at desc
      `);

      res.json({ ok: true, statuses: result.rows.map(normalizeCheckInSessionStatusRow) });
    })
  );

  app.post(
    '/check-ins',
    asyncRoute(async (req, res) => {
      const validationError = validateCheckInPayload(req.body);

      if (validationError) {
        res.status(400).json({ ok: false, error: validationError });
        return;
      }

      const existingResult = await pool.query(
        `
          select id, checked_out_at, checked_out_by_role, checked_out_by_label
          from check_in_records
          where session_id = $1 and lower(email) = lower($2)
          limit 1
        `,
        [req.body.sessionId, req.body.email]
      );

      const targetId =
        existingResult.rowCount > 0 && typeof existingResult.rows[0].id === 'string'
          ? existingResult.rows[0].id
          : req.body.id.trim();
      const shouldAutoCheckOut = isCheckInJourneyComplete(req.body);
      const existingCheckedOutAt = existingResult.rowCount > 0 ? existingResult.rows[0].checked_out_at : null;
      const existingCheckedOutByRole = existingResult.rowCount > 0 ? existingResult.rows[0].checked_out_by_role : null;
      const existingCheckedOutByLabel =
        existingResult.rowCount > 0 ? existingResult.rows[0].checked_out_by_label : null;
      const checkedOutAtValue =
        shouldAutoCheckOut ? existingCheckedOutAt ?? new Date().toISOString() : existingCheckedOutAt ?? null;
      const checkedOutByRoleValue =
        shouldAutoCheckOut
          ? existingCheckedOutByRole && ACTIVITY_LOG_ACTOR_ROLES.has(existingCheckedOutByRole)
            ? existingCheckedOutByRole
            : 'system'
          : existingCheckedOutByRole ?? null;
      const checkedOutByLabelValue =
        shouldAutoCheckOut ? existingCheckedOutByLabel ?? 'Automatisation Jour J' : existingCheckedOutByLabel ?? null;

      const preparationProgram = await fetchProgramWithSessions(pool, req.body.programId.trim(), 'id');
      const preparationTemplates = await loadGlobalAdminTemplates(pool);
      const preTestOverride = preparationProgram?.questionnaireOverrides?.pre_test;
      const preTestDefinition = preTestOverride?.sourceMode === 'url' || preTestOverride?.isActive === false ? null
        : preTestOverride?.definition?.questions?.length ? preTestOverride.definition
        : preparationTemplates?.candidateQuestionnaires?.pre_test || null;

      const result = await pool.query(
        `
          insert into check_in_records (
            id,
            program_id,
            session_id,
            submitted_at,
            discipline,
            first_name,
            last_name,
            role,
            site,
            service,
            email,
            signature_data_url,
            image_consent,
            completion_confirmed,
            fiap_start_answers,
            pre_test_answers,
            pre_test_definition,
            post_test_answers,
            fiap_end_answers,
            non_technical_competency_answers,
            satisfaction_answers,
            checked_out_at,
            checked_out_by_role,
            checked_out_by_label
          )
          values (
            $1,
            $2,
            $3,
            $4::timestamptz,
            $5,
            $6,
            $7,
            $8,
            $9,
            $10,
            $11,
            $12,
            $13,
            $14,
            $15::jsonb,
            $16::jsonb,
            $24::jsonb,
            $17::jsonb,
            $18::jsonb,
            $19::jsonb,
            $20::jsonb,
            $21::timestamptz,
            $22,
            $23
          )
          on conflict (id) do update
          set
            program_id = excluded.program_id,
            session_id = excluded.session_id,
            submitted_at = excluded.submitted_at,
            discipline = excluded.discipline,
            first_name = excluded.first_name,
            last_name = excluded.last_name,
            role = excluded.role,
            site = excluded.site,
            service = excluded.service,
            email = excluded.email,
            signature_data_url = excluded.signature_data_url,
            image_consent = excluded.image_consent,
            completion_confirmed = excluded.completion_confirmed,
            fiap_start_answers = excluded.fiap_start_answers,
            pre_test_answers = excluded.pre_test_answers,
            pre_test_definition = case when check_in_records.pre_test_answers = excluded.pre_test_answers then check_in_records.pre_test_definition else excluded.pre_test_definition end,
            post_test_answers = excluded.post_test_answers,
            fiap_end_answers = excluded.fiap_end_answers,
            non_technical_competency_answers = excluded.non_technical_competency_answers,
            satisfaction_answers = excluded.satisfaction_answers,
            checked_out_at = coalesce(excluded.checked_out_at, check_in_records.checked_out_at),
            checked_out_by_role = coalesce(excluded.checked_out_by_role, check_in_records.checked_out_by_role),
            checked_out_by_label = coalesce(excluded.checked_out_by_label, check_in_records.checked_out_by_label)
          returning *
        `,
        [
          targetId,
          req.body.programId.trim(),
          req.body.sessionId.trim(),
          req.body.submittedAt,
          req.body.discipline,
          req.body.firstName.trim(),
          req.body.lastName.trim(),
          req.body.role.trim(),
          req.body.site.trim(),
          req.body.service.trim(),
          req.body.email.trim(),
          req.body.signatureDataUrl,
          req.body.imageConsent,
          req.body.completionConfirmed === true,
          JSON.stringify(req.body.fiapStartAnswers ?? {}),
          JSON.stringify(req.body.preTestAnswers ?? {}),
          JSON.stringify(req.body.postTestAnswers ?? {}),
          JSON.stringify(req.body.fiapEndAnswers ?? {}),
          JSON.stringify(req.body.nonTechnicalCompetencyAnswers ?? {}),
          JSON.stringify(req.body.satisfactionAnswers ?? {}),
          checkedOutAtValue,
          checkedOutByRoleValue,
          checkedOutByLabelValue,
          JSON.stringify(req.body.preTestAnswers?.definitionSignature === questionnaireDefinitionSignature(preTestDefinition && { ...preTestDefinition, questions:preTestDefinition.questions.filter(q => q.evaluationMode !== 'knowledge_check' || !['medical','paramedical'].includes(q.audience) || q.audience === req.body.discipline) }) ? preTestDefinition : null),
        ]
      );

      const checkIn = normalizeCheckInRow(result.rows[0]);
      const actor = normalizeActivityActor(
        req.body?.actor,
        'user',
        `${checkIn.firstName} ${checkIn.lastName}`.trim() || checkIn.email
      );
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'check_in_saved',
        targetType: 'check_in',
        targetId: checkIn.id,
        targetLabel: `${checkIn.firstName} ${checkIn.lastName}`.trim() || checkIn.email || checkIn.id,
        details: {
          sessionId: checkIn.sessionId,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      if (shouldAutoCheckOut) {
        void appendActivityLog(pool, {
          actorRole: 'system',
          actorLabel: 'Automatisation Jour J',
          actionKey: 'check_in_checked_out',
          targetType: 'check_in',
          targetId: checkIn.id,
          targetLabel: `${checkIn.firstName} ${checkIn.lastName}`.trim() || checkIn.email || checkIn.id,
          details: {
            sessionId: checkIn.sessionId,
            automatic: true,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));
      }

      const program = await fetchProgramWithSessions(pool, checkIn.programId, 'id');
      if (program) {
        void queuePreTestCorrectionMailIfNeeded(pool, {
          program,
          checkIn,
          trigger:
            program.questionnaireMailSettings?.preTestCorrectionDeliveryTiming === 'after_pre_test' &&
            !shouldAutoCheckOut
              ? 'after_pre_test'
              : 'after_completion',
        }).catch((mailError) => console.error('pre_test_correction_queue_error', mailError));
        void queuePostTestCorrectionMailIfNeeded(pool, {
          program,
          checkIn,
          trigger:
            program.questionnaireMailSettings?.postTestCorrectionDeliveryTiming === 'after_post_test' &&
            !shouldAutoCheckOut
              ? 'after_post_test'
              : 'after_completion',
        }).catch((mailError) => console.error('post_test_correction_queue_error', mailError));
      }

      res.status(existingResult.rowCount > 0 ? 200 : 201).json({
        ok: true,
        checkIn,
        message:
          existingResult.rowCount > 0
            ? 'Check-in mis a jour sur le serveur.'
            : 'Check-in enregistre sur le serveur.',
      });
    })
  );

  app.patch(
    '/check-ins/:id/check-out',
    asyncRoute(async (req, res) => {
      const checkedOut = req.body?.checkedOut !== false;
      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');

      const result = await pool.query(
        `
          update check_in_records
          set
            checked_out_at = case when $2::boolean then now() else null end,
            checked_out_by_role = case when $2::boolean then $3 else null end,
            checked_out_by_label = case when $2::boolean then $4 else null end
          where id = $1
          returning *
        `,
        [req.params.id, checkedOut, actor.role, actor.label]
      );

      if (result.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'check_in_not_found' });
        return;
      }

      const checkIn = normalizeCheckInRow(result.rows[0]);
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'check_in_checked_out',
        targetType: 'check_in',
        targetId: checkIn.id,
        targetLabel: `${checkIn.firstName} ${checkIn.lastName}`.trim() || checkIn.email || checkIn.id,
        details: {
          sessionId: checkIn.sessionId,
          checkedOut,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      if (checkedOut) {
        const program = await fetchProgramWithSessions(pool, checkIn.programId, 'id');
        if (program) {
          void queuePreTestCorrectionMailIfNeeded(pool, {
            program,
            checkIn,
            trigger: 'after_completion',
          }).catch((mailError) => console.error('pre_test_correction_queue_error', mailError));
          void queuePostTestCorrectionMailIfNeeded(pool, {
            program,
            checkIn,
            trigger: 'after_completion',
          }).catch((mailError) => console.error('post_test_correction_queue_error', mailError));
        }
      }

      res.json({
        ok: true,
        checkIn,
        message: checkedOut ? 'Participant clôturé pour la session.' : 'Clôture du participant annulée.',
      });
    })
  );

  app.delete(
    '/check-ins/:id',
    asyncRoute(async (req, res) => {
      const result = await pool.query(
        `
          delete from check_in_records
          where id = $1
          returning *
        `,
        [req.params.id]
      );

      if (result.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'check_in_not_found', message: 'Check-in introuvable.' });
        return;
      }

      const checkIn = normalizeCheckInRow(result.rows[0]);
      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'check_in_deleted',
        targetType: 'check_in',
        targetId: checkIn.id,
        targetLabel: `${checkIn.firstName} ${checkIn.lastName}`.trim() || checkIn.email || checkIn.id,
        details: {
          sessionId: checkIn.sessionId,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        message: `Check-in supprimé : ${`${checkIn.firstName} ${checkIn.lastName}`.trim() || checkIn.email}.`,
      });
    })
  );

  app.patch(
    '/check-in-session-statuses/:sessionId/complete',
    asyncRoute(async (req, res) => {
      const completed = req.body?.completed !== false;
      const actor = normalizeActivityActor(req.body?.actor, 'admin', 'Back-office');
      const sessionResult = await pool.query(
        `
          select id, program_id
          from training_sessions
          where id = $1
          limit 1
        `,
        [req.params.sessionId]
      );

      if (sessionResult.rowCount === 0) {
        res.status(404).json({ ok: false, error: 'session_not_found' });
        return;
      }

      if (completed) {
        const upsertResult = await pool.query(
          `
            insert into check_in_session_statuses (
              session_id,
              program_id,
              completed_at,
              completed_by_role,
              completed_by_label
            )
            values ($1, $2, now(), $3, $4)
            on conflict (session_id) do update
            set
              program_id = excluded.program_id,
              completed_at = now(),
              completed_by_role = excluded.completed_by_role,
              completed_by_label = excluded.completed_by_label,
              updated_at = now()
            returning *
          `,
          [req.params.sessionId, sessionResult.rows[0].program_id, actor.role, actor.label]
        );

        const status = normalizeCheckInSessionStatusRow(upsertResult.rows[0]);
        let generationMessage = '';
        try {
          const generatedDocuments = await generateSessionClosureArtifacts(pool, req.params.sessionId, 'all', actor);
          const generatedCount = generatedDocuments.filter(
            (document) =>
              document.status === 'generated' || document.status === 'queued' || document.status === 'sent'
          ).length;
          const missingCount = generatedDocuments.filter((document) => document.status === 'missing').length;
          generationMessage =
            generatedCount > 0 || missingCount > 0
              ? ` ${generatedCount} document(s) prepares, ${missingCount} manquant(s).`
              : '';
        } catch (generationError) {
          console.error('session_closure_generation_error', generationError);
          generationMessage = ' La generation automatique des documents doit etre relancee manuellement.';
        }

        let followUpMessage = '';
        try {
          const followUpResult = await createOrRefreshFollowUpCampaignsForSession(pool, req.params.sessionId, actor);
          if (followUpResult?.ok && Array.isArray(followUpResult.campaigns) && followUpResult.campaigns.length > 0) {
            followUpMessage = ` ${followUpResult.campaigns.length} suivi(s) J+90 planifie(s).`;
          }
        } catch (followUpError) {
          console.error('follow_up_campaign_schedule_error', followUpError);
          followUpMessage = ' Le suivi J+90 devra etre relance manuellement.';
        }

        void appendActivityLog(pool, {
          actorRole: actor.role,
          actorLabel: actor.label,
          actionKey: 'check_in_session_completed',
          targetType: 'training_session',
          targetId: status.sessionId,
          targetLabel: status.sessionId,
          details: {
            programId: status.programId,
            completed: true,
          },
        }).catch((activityError) => console.error('activity_log_error', activityError));

        res.json({
          ok: true,
          status,
          message: `Session Jour J clôturée.${generationMessage}${followUpMessage}`,
        });
        return;
      }

      try {
        await disablePendingFollowUpCampaignsForSession(pool, req.params.sessionId, actor);
      } catch (followUpDisableError) {
        console.error('follow_up_campaign_disable_error', followUpDisableError);
      }

      await pool.query('delete from check_in_session_statuses where session_id = $1', [req.params.sessionId]);
      void appendActivityLog(pool, {
        actorRole: actor.role,
        actorLabel: actor.label,
        actionKey: 'check_in_session_completed',
        targetType: 'training_session',
        targetId: req.params.sessionId,
        targetLabel: req.params.sessionId,
        details: {
          programId: sessionResult.rows[0].program_id,
          completed: false,
        },
      }).catch((activityError) => console.error('activity_log_error', activityError));

      res.json({
        ok: true,
        status: null,
        message: 'Clôture de session annulée.',
      });
    })
  );

  app.post(
    '/check-in-session-statuses/:sessionId/generate-documents',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const mode = ['missing', 'attendance_only', 'candidate_only', 'certificate_only'].includes(req.body?.mode)
        ? req.body.mode
        : 'all';
      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role,
        adminContext.session.username || 'Back-office'
      );

      const documents = await generateSessionClosureArtifacts(pool, req.params.sessionId, mode, actor);
      res.json({
        ok: true,
        documents,
        message:
          mode === 'missing'
            ? 'Documents manquants ou en echec regeneres.'
            : 'Generation des documents de cloture terminee.',
      });
    })
  );

  app.post(
    '/check-in-session-statuses/:sessionId/archive-documents',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role,
        adminContext.session.username || 'Back-office'
      );
      const documents = await archiveSessionGeneratedDocuments(pool, req.params.sessionId, actor);

      res.json({
        ok: true,
        documents,
        message:
          documents.length > 0
            ? `${documents.length} document(s) de session archivés.`
            : 'Aucun document de session à archiver.',
      });
    })
  );

  app.delete(
    '/check-in-session-statuses/:sessionId/purge-documents',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role,
        adminContext.session.username || 'Back-office'
      );
      const purgedDocuments = await purgeArchivedSessionGeneratedDocuments(pool, req.params.sessionId, actor);

      res.json({
        ok: true,
        purgedCount: purgedDocuments.length,
        message:
          purgedDocuments.length > 0
            ? `${purgedDocuments.length} document(s) archivé(s) supprimé(s).`
            : 'Aucun document archivé à purger pour cette session.',
      });
    })
  );

  app.get(
    '/check-in-session-statuses/:sessionId/documents.zip',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      try {
        const zipFile = await buildSessionGeneratedDocumentsZip(pool, req.params.sessionId);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${zipFile.fileName}"`);
        res.setHeader('Content-Length', String(zipFile.buffer.length));
        res.send(zipFile.buffer);
      } catch (error) {
        if (error?.statusCode === 404) {
          res.status(404).json({
            ok: false,
            error: 'session_generated_documents_not_found',
            message: "Aucun document PDF n'est disponible pour cette session.",
          });
          return;
        }

        throw error;
      }
    })
  );

  app.post(
    '/check-ins/:id/generate-documents',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const mode = ['bundle_only', 'certificate_only'].includes(req.body?.mode) ? req.body.mode : 'all';
      const actor = normalizeActivityActor(
        req.body?.actor,
        adminContext.session.role,
        adminContext.session.username || 'Back-office'
      );

      const documents = await generateCheckInClosureArtifacts(pool, req.params.id, mode, actor);
      res.json({
        ok: true,
        documents,
        message:
          mode === 'certificate_only'
            ? 'Attestation regeneree et file d envoi mise a jour.'
            : 'Dossier candidat regenere.',
      });
    })
  );

  app.get(
    '/check-in-session-statuses/:sessionId/document-readiness',
    asyncRoute(async (req, res) => {
      const adminContext = await requireAdminSessionContext(req, res);
      if (!adminContext) {
        return;
      }

      const sessionId = asTrimmedString(req.params.sessionId);
      const existingDocuments = await loadSessionGeneratedDocuments(pool, sessionId);
      const templates = await loadGlobalAdminTemplates(pool);
      const checkInsResult = await pool.query(
        `
          select *
          from check_in_records
          where session_id = $1
          order by last_name asc, first_name asc, submitted_at asc
        `,
        [sessionId]
      );

      const byCheckInId = new Map(
        existingDocuments
          .filter((document) => document.checkInId)
          .map((document) => [`${document.documentKind}:${document.checkInId}`, document])
      );
      const missingParticipants = checkInsResult.rows.map((row) => {
        const checkIn = normalizeCheckInRow(row);
        const closureState = getCheckInClosureState(checkIn, templates);
        return {
          checkInId: checkIn.id,
          fullName: `${checkIn.firstName} ${checkIn.lastName}`.trim() || checkIn.email,
          ready: closureState.complete,
          missingItems: closureState.missingItems.map(formatCheckInMissingItemLabel),
          bundleStatus: byCheckInId.get(`candidate_bundle:${checkIn.id}`)?.status || 'pending',
          certificateStatus: byCheckInId.get(`attendance_certificate:${checkIn.id}`)?.status || 'pending',
        };
      });

      res.json({
        ok: true,
        sessionId,
        participants: missingParticipants,
      });
    })
  );
}
