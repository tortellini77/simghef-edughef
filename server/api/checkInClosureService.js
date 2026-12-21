import fs from 'node:fs/promises';
import path from 'node:path';

export function createCheckInClosureService(deps) {
  const {
    getGeneratedDocumentsRoot,
    sanitizeFileSegment,
    persistBinaryUploadedAsset,
    upsertSessionGeneratedDocument,
    queueOutboundMailJob,
    appendActivityLog,
    triggerOutboundMailProcessing,
    formatDisplayDate,
    formatLongDateLabel,
    loadGlobalAdminTemplates,
    fetchProgramWithSessions,
    loadSessionGeneratedDocuments,
    normalizeSessionRow,
    normalizeCheckInRow,
    normalizeRegistrationRow,
    normalizeTrainerAttendanceRow,
    getCheckInClosureState,
    buildAttendanceSheetPdfBuffer,
    buildCandidateBundlePdfBuffer,
    buildAttendanceCertificatePdfBuffer,
  } = deps;

  function buildSessionStorageDescriptor(program, session) {
    const year = String(session.date || '').slice(0, 4) || 'sessions';
    const sessionSlug = [
      session.date,
      sanitizeFileSegment(program.title, 'formation'),
      sanitizeFileSegment(session.site, 'site'),
      sanitizeFileSegment(session.room, 'salle'),
    ]
      .filter(Boolean)
      .join('__');
    const relativeDirectory = path.join('sessions', year, sessionSlug);
    return {
      relativeDirectory,
      absoluteDirectory: path.join(getGeneratedDocumentsRoot(), relativeDirectory),
      participantDirectory: path.join(getGeneratedDocumentsRoot(), relativeDirectory, 'participants'),
      attestationDirectory: path.join(getGeneratedDocumentsRoot(), relativeDirectory, 'attestations'),
    };
  }

  async function archiveGeneratedPdf(queryable, input) {
    const descriptor = buildSessionStorageDescriptor(input.program, input.session);
    const targetDirectory =
      input.documentKind === 'session_attendance_sheet'
        ? descriptor.absoluteDirectory
        : input.documentKind === 'attendance_certificate'
          ? descriptor.attestationDirectory
          : descriptor.participantDirectory;
    await fs.mkdir(targetDirectory, { recursive: true });

    const absolutePath = path.join(targetDirectory, input.fileName);
    await fs.writeFile(absolutePath, input.buffer);

    const uploadedAsset = await persistBinaryUploadedAsset(queryable, {
      buffer: input.buffer,
      fileName: input.fileName,
      mimeType: 'application/pdf',
      storageKind: `generated_${input.documentKind}`,
    });

    return {
      uploadedAssetId: uploadedAsset.assetId,
      assetUrl: uploadedAsset.url,
      storageDirectory: path.relative(getGeneratedDocumentsRoot(), targetDirectory),
      storagePath: path.relative(getGeneratedDocumentsRoot(), absolutePath),
    };
  }

  async function deletePendingGeneratedDocumentMailJobs(queryable, generatedDocumentId) {
    await queryable.query(
      `
        delete from outbound_mail_jobs
        where coalesce(metadata->>'generatedDocumentId', '') = $1
          and status in ('queued', 'previewed', 'failed')
      `,
      [generatedDocumentId]
    );
  }

  function buildGeneratedDocumentZipEntryName(document) {
    const fileName = document.fileName || `${document.documentKind}.pdf`;

    if (document.documentKind === 'session_attendance_sheet') {
      return path.posix.join('emargement', fileName);
    }

    if (document.documentKind === 'attendance_certificate') {
      return path.posix.join('attestations', fileName);
    }

    if (document.documentKind === 'candidate_bundle') {
      return path.posix.join('participants', fileName);
    }

    return path.posix.join('documents', fileName);
  }

  const ZIP_CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let index = 0; index < 256; index += 1) {
      let value = index;
      for (let bit = 0; bit < 8; bit += 1) {
        value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
      }
      table[index] = value >>> 0;
    }
    return table;
  })();

  function computeZipCrc32(buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) {
      crc = ZIP_CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeZipDosDateTime(input) {
    const date = input instanceof Date && !Number.isNaN(input.getTime()) ? input : new Date();
    const year = Math.max(1980, date.getFullYear());
    const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
    return {
      dosDate: dosDate & 0xffff,
      dosTime: dosTime & 0xffff,
    };
  }

  function buildStoredZipBuffer(entries) {
    const localChunks = [];
    const centralChunks = [];
    let currentOffset = 0;

    entries.forEach((entry) => {
      const nameBuffer = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
      const dataBuffer = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
      const crc32 = computeZipCrc32(dataBuffer);
      const { dosDate, dosTime } = encodeZipDosDateTime(entry.modifiedAt);

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(0, 6);
      localHeader.writeUInt16LE(0, 8);
      localHeader.writeUInt16LE(dosTime, 10);
      localHeader.writeUInt16LE(dosDate, 12);
      localHeader.writeUInt32LE(crc32, 14);
      localHeader.writeUInt32LE(dataBuffer.length, 18);
      localHeader.writeUInt32LE(dataBuffer.length, 22);
      localHeader.writeUInt16LE(nameBuffer.length, 26);
      localHeader.writeUInt16LE(0, 28);
      localChunks.push(localHeader, nameBuffer, dataBuffer);

      const centralHeader = Buffer.alloc(46);
      centralHeader.writeUInt32LE(0x02014b50, 0);
      centralHeader.writeUInt16LE(20, 4);
      centralHeader.writeUInt16LE(20, 6);
      centralHeader.writeUInt16LE(0, 8);
      centralHeader.writeUInt16LE(0, 10);
      centralHeader.writeUInt16LE(dosTime, 12);
      centralHeader.writeUInt16LE(dosDate, 14);
      centralHeader.writeUInt32LE(crc32, 16);
      centralHeader.writeUInt32LE(dataBuffer.length, 20);
      centralHeader.writeUInt32LE(dataBuffer.length, 24);
      centralHeader.writeUInt16LE(nameBuffer.length, 28);
      centralHeader.writeUInt16LE(0, 30);
      centralHeader.writeUInt16LE(0, 32);
      centralHeader.writeUInt16LE(0, 34);
      centralHeader.writeUInt16LE(0, 36);
      centralHeader.writeUInt32LE(0, 38);
      centralHeader.writeUInt32LE(currentOffset, 42);
      centralChunks.push(centralHeader, nameBuffer);

      currentOffset += localHeader.length + nameBuffer.length + dataBuffer.length;
    });

    const centralDirectoryOffset = currentOffset;
    const centralDirectorySize = centralChunks.reduce((total, chunk) => total + chunk.length, 0);
    const endOfCentralDirectory = Buffer.alloc(22);
    endOfCentralDirectory.writeUInt32LE(0x06054b50, 0);
    endOfCentralDirectory.writeUInt16LE(0, 4);
    endOfCentralDirectory.writeUInt16LE(0, 6);
    endOfCentralDirectory.writeUInt16LE(entries.length, 8);
    endOfCentralDirectory.writeUInt16LE(entries.length, 10);
    endOfCentralDirectory.writeUInt32LE(centralDirectorySize, 12);
    endOfCentralDirectory.writeUInt32LE(centralDirectoryOffset, 16);
    endOfCentralDirectory.writeUInt16LE(0, 20);

    return Buffer.concat([...localChunks, ...centralChunks, endOfCentralDirectory]);
  }

  async function loadGeneratedDocumentBinary(queryable, document) {
    const relativeStoragePath = typeof document.storagePath === 'string' ? document.storagePath.trim() : '';
    if (relativeStoragePath) {
      const absoluteStoragePath = path.join(getGeneratedDocumentsRoot(), relativeStoragePath);
      try {
        return await fs.readFile(absoluteStoragePath);
      } catch {
        // Fall back to the uploaded asset copy below.
      }
    }

    if (document.uploadedAssetId) {
      const uploadedAssetResult = await queryable.query(
        `
          select binary_data
          from uploaded_assets
          where id = $1
          limit 1
        `,
        [document.uploadedAssetId]
      );

      if (uploadedAssetResult.rowCount > 0 && uploadedAssetResult.rows[0]?.binary_data) {
        return Buffer.from(uploadedAssetResult.rows[0].binary_data);
      }
    }

    return null;
  }

  async function buildSessionGeneratedDocumentsZip(queryable, sessionId) {
    const context = await buildSessionClosureContext(queryable, sessionId);
    if (!context) {
      const error = new Error('session_closure_context_not_found');
      error.statusCode = 404;
      throw error;
    }

    const generatedDocuments = (await loadSessionGeneratedDocuments(queryable, sessionId)).filter((document) =>
      document.documentKind !== 'trainer_mission_order' && ['generated', 'queued', 'sent', 'archived'].includes(document.status)
    );

    const usedEntryNames = new Map();
    const zipEntries = [];

    for (const document of generatedDocuments) {
      const binary = await loadGeneratedDocumentBinary(queryable, document);
      if (!binary) {
        continue;
      }

      const baseName = buildGeneratedDocumentZipEntryName(document);
      const currentCount = usedEntryNames.get(baseName) ?? 0;
      usedEntryNames.set(baseName, currentCount + 1);
      const extension = path.extname(baseName);
      const stem = extension ? baseName.slice(0, -extension.length) : baseName;
      const zipEntryName = currentCount === 0 ? baseName : `${stem}__${currentCount + 1}${extension}`;

      zipEntries.push({
        name: zipEntryName,
        data: binary,
        modifiedAt: document.updatedAt || document.createdAt,
      });
    }

    if (zipEntries.length === 0) {
      const error = new Error('session_generated_documents_not_found');
      error.statusCode = 404;
      throw error;
    }

    return {
      buffer: buildStoredZipBuffer(zipEntries),
      fileName: `${sanitizeFileSegment(context.program.title, 'formation')}__${context.session.date}__documents-session.zip`,
      documentCount: zipEntries.length,
    };
  }

  async function archiveSessionGeneratedDocuments(queryable, sessionId, actor) {
    const existingDocuments = (await loadSessionGeneratedDocuments(queryable, sessionId))
      .filter((document) => document.documentKind !== 'trainer_mission_order');
    if (existingDocuments.length === 0) {
      return [];
    }

    const generatedDocumentIds = existingDocuments.map((document) => document.id);
    await queryable.query(
      `
        update session_generated_documents
        set status = 'archived'
        where session_id = $1 and document_kind <> 'trainer_mission_order'
      `,
      [sessionId]
    );
    await queryable.query(
      `
        update outbound_mail_jobs
        set status = 'archived'
        where coalesce(metadata->>'generatedDocumentId', '') = any($1::text[])
      `,
      [generatedDocumentIds]
    );

    void appendActivityLog(queryable, {
      actorRole: actor.role,
      actorLabel: actor.label,
      actionKey: 'session_generated_document_updated',
      targetType: 'training_session',
      targetId: sessionId,
      targetLabel: sessionId,
      details: {
        status: 'archived',
        sessionId,
        documentCount: existingDocuments.length,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    return loadSessionGeneratedDocuments(queryable, sessionId);
  }

  async function purgeArchivedSessionGeneratedDocuments(queryable, sessionId, actor) {
    const archivedDocuments = (await loadSessionGeneratedDocuments(queryable, sessionId)).filter(
      (document) => document.status === 'archived' && document.documentKind !== 'trainer_mission_order'
    );

    if (archivedDocuments.length === 0) {
      return [];
    }

    const generatedDocumentIds = archivedDocuments.map((document) => document.id);
    const generatedAssetIds = archivedDocuments
      .map((document) => document.uploadedAssetId)
      .filter((value) => typeof value === 'string' && value.trim().length > 0);

    await queryable.query(
      `
        delete from outbound_mail_jobs
        where coalesce(metadata->>'generatedDocumentId', '') = any($1::text[])
      `,
      [generatedDocumentIds]
    );
    await queryable.query(
      `
        delete from session_generated_documents
        where id = any($1::text[])
      `,
      [generatedDocumentIds]
    );
    if (generatedAssetIds.length > 0) {
      await queryable.query(
        `
          delete from uploaded_assets
          where id = any($1::text[])
            and storage_kind like 'generated_%'
        `,
        [generatedAssetIds]
      );
    }

    const cleanedDirectories = new Set();
    for (const document of archivedDocuments) {
      const relativeStoragePath = typeof document.storagePath === 'string' ? document.storagePath.trim() : '';
      const relativeStorageDirectory =
        typeof document.storageDirectory === 'string' ? document.storageDirectory.trim() : '';

      if (relativeStoragePath) {
        const absoluteStoragePath = path.join(getGeneratedDocumentsRoot(), relativeStoragePath);
        await fs.rm(absoluteStoragePath, { force: true }).catch(() => undefined);
      }

      if (relativeStorageDirectory && !cleanedDirectories.has(relativeStorageDirectory)) {
        cleanedDirectories.add(relativeStorageDirectory);
        const absoluteStorageDirectory = path.join(getGeneratedDocumentsRoot(), relativeStorageDirectory);
        await fs.rmdir(absoluteStorageDirectory).catch(() => undefined);
      }
    }

    void appendActivityLog(queryable, {
      actorRole: actor.role,
      actorLabel: actor.label,
      actionKey: 'session_generated_document_updated',
      targetType: 'training_session',
      targetId: sessionId,
      targetLabel: sessionId,
      details: {
        status: 'purged',
        sessionId,
        documentCount: archivedDocuments.length,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    return archivedDocuments;
  }

  async function queueAttendanceCertificateMail(queryable, context, record, generatedDocument, actor) {
    const subject = `Attestation de formation - ${context.program.title} - ${formatDisplayDate(context.session.date)}`;
    const bodyText = [
      `Bonjour ${record.firstName} ${record.lastName},`,
      '',
      `Veuillez trouver en piece jointe votre attestation de formation pour la session "${context.program.title}" du ${formatLongDateLabel(context.session.date)}.`,
      '',
      'Cordialement,',
      'SIMGHEF',
    ].join('\n');

    await deletePendingGeneratedDocumentMailJobs(queryable, generatedDocument.id);
    return queueOutboundMailJob(queryable, {
      jobKind: 'manual',
      recipientEmail: record.email,
      recipientName: `${record.firstName} ${record.lastName}`.trim(),
      subject,
      bodyText,
      relatedProgramId: context.program.id,
      relatedSessionId: context.session.id,
      status: 'queued',
      metadata: {
        generatedDocumentId: generatedDocument.id,
        generatedAssetId: generatedDocument.uploadedAssetId,
        generatedFileName: generatedDocument.fileName,
        generatedMimeType: 'application/pdf',
        generatedDocumentKind: 'attendance_certificate',
        targetDate: context.session.date,
        sendAfterHour: 17,
        actorRole: actor.role,
        actorLabel: actor.label,
      },
    });
  }

  async function generateSessionAttendanceSheetDocument(queryable, context, actor) {
    const participantCount = Array.isArray(context.records) ? context.records.length : 0;
    const trainerCount = Array.isArray(context.trainerAttendances) ? context.trainerAttendances.length : 0;

    if (participantCount === 0 && trainerCount === 0) {
      return upsertSessionGeneratedDocument(queryable, {
        programId: context.program.id,
        sessionId: context.session.id,
        documentKind: 'session_attendance_sheet',
        status: 'missing',
        fileName: '00_feuille_emargement_generale.pdf',
        errorMessage: 'Aucun participant ni formateur émargé pour cette session.',
        metadata: {
          participantCount: 0,
          trainerCount: 0,
        },
      });
    }

    const buffer = await buildAttendanceSheetPdfBuffer(queryable, context);
    const archived = await archiveGeneratedPdf(queryable, {
      ...context,
      documentKind: 'session_attendance_sheet',
      fileName: '00_feuille_emargement_generale.pdf',
      buffer,
    });
    const generated = await upsertSessionGeneratedDocument(queryable, {
      programId: context.program.id,
      sessionId: context.session.id,
      documentKind: 'session_attendance_sheet',
      status: 'generated',
      uploadedAssetId: archived.uploadedAssetId,
      fileName: '00_feuille_emargement_generale.pdf',
      storageDirectory: archived.storageDirectory,
      storagePath: archived.storagePath,
      errorMessage: null,
      metadata: {
        participantCount,
        trainerCount,
      },
    });

    void appendActivityLog(queryable, {
      actorRole: actor.role,
      actorLabel: actor.label,
      actionKey: 'session_generated_document_updated',
      targetType: 'session_generated_document',
      targetId: generated.id,
      targetLabel: 'Feuille d emargement generale',
      details: {
        documentKind: generated.documentKind,
        status: generated.status,
        sessionId: context.session.id,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    return generated;
  }

  async function generateCandidateBundleDocument(queryable, context, record, actor) {
    const closureState = getCheckInClosureState(record, context.templates);
    const fileName = `${sanitizeFileSegment(record.lastName, 'participant')}__${sanitizeFileSegment(record.firstName, 'participant')}__dossier-session.pdf`;

    if (!closureState.complete) {
      return upsertSessionGeneratedDocument(queryable, {
        programId: context.program.id,
        sessionId: context.session.id,
        checkInId: record.id,
        documentKind: 'candidate_bundle',
        status: 'missing',
        fileName,
        recipientEmail: record.email,
        errorMessage: `Pieces manquantes : ${closureState.missingItems.join(', ')}`,
        metadata: {
          candidateName: `${record.firstName} ${record.lastName}`.trim(),
          missingItems: closureState.missingItems,
        },
      });
    }

    const buffer = await buildCandidateBundlePdfBuffer(queryable, context, record);
    const archived = await archiveGeneratedPdf(queryable, {
      ...context,
      documentKind: 'candidate_bundle',
      fileName,
      buffer,
    });
    const generated = await upsertSessionGeneratedDocument(queryable, {
      programId: context.program.id,
      sessionId: context.session.id,
      checkInId: record.id,
      documentKind: 'candidate_bundle',
      status: 'generated',
      uploadedAssetId: archived.uploadedAssetId,
      fileName,
      storageDirectory: archived.storageDirectory,
      storagePath: archived.storagePath,
      recipientEmail: record.email,
      errorMessage: null,
      metadata: {
        candidateName: `${record.firstName} ${record.lastName}`.trim(),
        missingItems: [],
      },
    });

    void appendActivityLog(queryable, {
      actorRole: actor.role,
      actorLabel: actor.label,
      actionKey: 'session_generated_document_updated',
      targetType: 'session_generated_document',
      targetId: generated.id,
      targetLabel: `${record.firstName} ${record.lastName}`.trim(),
      details: {
        documentKind: generated.documentKind,
        status: generated.status,
        sessionId: context.session.id,
        checkInId: record.id,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    return generated;
  }

  async function generateAttendanceCertificateDocument(queryable, context, record, actor) {
    const fileName = `${sanitizeFileSegment(record.lastName, 'participant')}__${sanitizeFileSegment(record.firstName, 'participant')}__attestation.pdf`;
    const closureState = getCheckInClosureState(record, context.templates);

    if (!record.email) {
      return upsertSessionGeneratedDocument(queryable, {
        programId: context.program.id,
        sessionId: context.session.id,
        checkInId: record.id,
        documentKind: 'attendance_certificate',
        status: 'missing',
        fileName,
        errorMessage: 'Adresse mail manquante pour le candidat.',
        metadata: {
          candidateName: `${record.firstName} ${record.lastName}`.trim(),
          missingItems: ['email'],
        },
      });
    }

    if (!closureState.complete) {
      return upsertSessionGeneratedDocument(queryable, {
        programId: context.program.id,
        sessionId: context.session.id,
        checkInId: record.id,
        documentKind: 'attendance_certificate',
        status: 'missing',
        fileName,
        recipientEmail: record.email,
        errorMessage: `Attestation differee. Pieces manquantes : ${closureState.missingItems.join(', ')}`,
        metadata: {
          candidateName: `${record.firstName} ${record.lastName}`.trim(),
          missingItems: closureState.missingItems,
        },
      });
    }

    const buffer = await buildAttendanceCertificatePdfBuffer(queryable, context, record);
    const archived = await archiveGeneratedPdf(queryable, {
      ...context,
      documentKind: 'attendance_certificate',
      fileName,
      buffer,
    });
    const generated = await upsertSessionGeneratedDocument(queryable, {
      programId: context.program.id,
      sessionId: context.session.id,
      checkInId: record.id,
      documentKind: 'attendance_certificate',
      status: 'generated',
      uploadedAssetId: archived.uploadedAssetId,
      fileName,
      storageDirectory: archived.storageDirectory,
      storagePath: archived.storagePath,
      recipientEmail: record.email,
      errorMessage: null,
      metadata: {
        candidateName: `${record.firstName} ${record.lastName}`.trim(),
        missingItems: [],
      },
    });

    await queueAttendanceCertificateMail(queryable, context, record, generated, actor);
    const queuedDocument = await upsertSessionGeneratedDocument(queryable, {
      ...generated,
      status: 'queued',
      metadata: {
        ...generated.metadata,
        queuedForMailAt: new Date().toISOString(),
      },
    });

    void appendActivityLog(queryable, {
      actorRole: actor.role,
      actorLabel: actor.label,
      actionKey: 'session_generated_document_updated',
      targetType: 'session_generated_document',
      targetId: queuedDocument.id,
      targetLabel: `${record.firstName} ${record.lastName}`.trim(),
      details: {
        documentKind: queuedDocument.documentKind,
        status: queuedDocument.status,
        sessionId: context.session.id,
        checkInId: record.id,
      },
    }).catch((activityError) => console.error('activity_log_error', activityError));

    triggerOutboundMailProcessing();
    return queuedDocument;
  }

  async function buildSessionClosureContext(queryable, sessionId) {
    const sessionResult = await queryable.query(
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
        where id = $1
        limit 1
      `,
      [sessionId]
    );

    if (sessionResult.rowCount === 0) {
      return null;
    }

    const session = normalizeSessionRow(sessionResult.rows[0]);
    const program = await fetchProgramWithSessions(queryable, sessionResult.rows[0].program_id);
    if (!program) {
      return null;
    }

    const templates = await loadGlobalAdminTemplates(queryable);
    const checkInsResult = await queryable.query(
      `
        select *
        from check_in_records
        where session_id = $1
        order by last_name asc, first_name asc, submitted_at asc
      `,
      [sessionId]
    );

    const registrationsResult = await queryable.query(
      `
        select *
        from registrations
        where session_id = $1
          and coalesce(cancellation_status, '') <> 'approved'
        order by submitted_at asc
      `,
      [sessionId]
    );

    const trainerAttendanceResult = await queryable.query(
      `
        select *
        from check_in_trainer_attendance
        where session_id = $1
        order by sort_order asc, created_at asc
      `,
      [sessionId]
    );

    return {
      program,
      session,
      templates,
      records: checkInsResult.rows.map(normalizeCheckInRow),
      registrations: registrationsResult.rows.map(normalizeRegistrationRow),
      trainerAttendances: trainerAttendanceResult.rows.map(normalizeTrainerAttendanceRow),
    };
  }

  async function generateSessionClosureArtifacts(queryable, sessionId, mode, actor) {
    const context = await buildSessionClosureContext(queryable, sessionId);
    if (!context) {
      const error = new Error('session_closure_context_not_found');
      error.statusCode = 404;
      throw error;
    }

    const existingDocuments = await loadSessionGeneratedDocuments(queryable, sessionId);
    const existingByKey = new Map(
      existingDocuments.map((document) => [`${document.documentKind}:${document.checkInId ?? 'session'}`, document])
    );
    const shouldRefreshDocument = (documentKind, checkInId = '') => {
      if (mode === 'all') {
        return true;
      }
      if (mode === 'missing') {
        const existing = existingByKey.get(`${documentKind}:${checkInId || 'session'}`);
        return !existing || existing.status === 'missing' || existing.status === 'failed';
      }
      if (mode === 'attendance_only') {
        return documentKind === 'session_attendance_sheet';
      }
      if (mode === 'candidate_only') {
        return documentKind === 'candidate_bundle';
      }
      if (mode === 'certificate_only') {
        return documentKind === 'attendance_certificate';
      }
      return false;
    };

    if (shouldRefreshDocument('session_attendance_sheet')) {
      await generateSessionAttendanceSheetDocument(queryable, context, actor);
    }

    for (const record of context.records) {
      if (shouldRefreshDocument('candidate_bundle', record.id)) {
        await generateCandidateBundleDocument(queryable, context, record, actor);
      }

      if (shouldRefreshDocument('attendance_certificate', record.id)) {
        await generateAttendanceCertificateDocument(queryable, context, record, actor);
      }
    }

    return loadSessionGeneratedDocuments(queryable, sessionId);
  }

  async function generateCheckInClosureArtifacts(queryable, checkInId, mode, actor) {
    const checkInResult = await queryable.query(
      `
        select *
        from check_in_records
        where id = $1
        limit 1
      `,
      [checkInId]
    );

    if (checkInResult.rowCount === 0) {
      const error = new Error('check_in_not_found');
      error.statusCode = 404;
      throw error;
    }

    const record = normalizeCheckInRow(checkInResult.rows[0]);
    const context = await buildSessionClosureContext(queryable, record.sessionId);
    if (!context) {
      const error = new Error('session_closure_context_not_found');
      error.statusCode = 404;
      throw error;
    }

    if (mode === 'all' || mode === 'bundle_only') {
      await generateCandidateBundleDocument(queryable, context, record, actor);
    }

    if (mode === 'all' || mode === 'certificate_only') {
      await generateAttendanceCertificateDocument(queryable, context, record, actor);
    }

    const allDocuments = await loadSessionGeneratedDocuments(queryable, record.sessionId);
    return allDocuments.filter((document) => document.checkInId === record.id);
  }

  return {
    archiveSessionGeneratedDocuments,
    buildSessionGeneratedDocumentsZip,
    generateSessionClosureArtifacts,
    generateCheckInClosureArtifacts,
    purgeArchivedSessionGeneratedDocuments,
  };
}
