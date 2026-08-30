export function createActivityDocumentHelpers(deps) {
  const {
    crypto,
    asTrimmedString,
    normalizeDocumentDeliveryLogRow,
    normalizeActivityLogRow,
    normalizeSessionGeneratedDocumentRow,
    ACTIVITY_LOG_ACTOR_ROLES,
    SESSION_GENERATED_DOCUMENT_KINDS,
    SESSION_GENERATED_DOCUMENT_STATUSES,
  } = deps;

  function createDocumentDeliveryLogKey(input) {
    return [
      input.programId,
      input.sessionId,
      input.documentId,
      input.stage,
      input.timing ?? 'none',
      input.channel,
    ].join(':');
  }

  function normalizeActivityActor(value, fallbackRole = 'system', fallbackLabel = '') {
    if (value && typeof value === 'object') {
      const role = ACTIVITY_LOG_ACTOR_ROLES.has(value.role) ? value.role : fallbackRole;
      const label = asTrimmedString(value.label) || fallbackLabel;
      return { role, label };
    }

    return {
      role: fallbackRole,
      label: fallbackLabel,
    };
  }

  function normalizeActivityDetails(value) {
    return value && typeof value === 'object' ? value : {};
  }

  async function appendActivityLog(queryable, input) {
    await queryable.query(
      `
        insert into activity_logs (
          id,
          actor_role,
          actor_label,
          action_key,
          target_type,
          target_id,
          target_label,
          details
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
      `,
      [
        crypto.randomUUID(),
        input.actorRole,
        input.actorLabel ?? '',
        input.actionKey,
        input.targetType ?? '',
        input.targetId ?? '',
        input.targetLabel ?? '',
        JSON.stringify(normalizeActivityDetails(input.details)),
      ]
    );
  }

  function buildSessionGeneratedDocumentScopeKey(checkInId) {
    return asTrimmedString(checkInId) || 'session';
  }

  async function upsertSessionGeneratedDocument(queryable, input) {
    const status = SESSION_GENERATED_DOCUMENT_STATUSES.has(input.status) ? input.status : 'pending';
    const documentKind = SESSION_GENERATED_DOCUMENT_KINDS.has(input.documentKind)
      ? input.documentKind
      : 'session_attendance_sheet';
    const now = new Date().toISOString();
    const generatedAt =
      status === 'generated' || status === 'queued' || status === 'sent'
        ? input.generatedAt || now
        : input.generatedAt || null;
    const sentAt = status === 'sent' ? input.sentAt || now : input.sentAt || null;
    const result = await queryable.query(
      `
        insert into session_generated_documents (
          id,
          program_id,
          session_id,
          check_in_id,
          scope_key,
          document_kind,
          status,
          uploaded_asset_id,
          file_name,
          storage_directory,
          storage_path,
          recipient_email,
          error_message,
          metadata,
          generated_at,
          sent_at
        )
        values (
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          $7,
          $8,
          $9,
          $10,
          $11,
          $12,
          $13,
          $14::jsonb,
          $15,
          $16
        )
        on conflict (session_id, document_kind, scope_key) do update
        set
          program_id = excluded.program_id,
          check_in_id = excluded.check_in_id,
          status = excluded.status,
          uploaded_asset_id = excluded.uploaded_asset_id,
          file_name = excluded.file_name,
          storage_directory = excluded.storage_directory,
          storage_path = excluded.storage_path,
          recipient_email = excluded.recipient_email,
          error_message = excluded.error_message,
          metadata = excluded.metadata,
          generated_at = excluded.generated_at,
          sent_at = excluded.sent_at
        returning *
      `,
      [
        asTrimmedString(input.id) || crypto.randomUUID(),
        asTrimmedString(input.programId),
        asTrimmedString(input.sessionId),
        asTrimmedString(input.checkInId) || null,
        buildSessionGeneratedDocumentScopeKey(input.checkInId),
        documentKind,
        status,
        asTrimmedString(input.uploadedAssetId) || null,
        asTrimmedString(input.fileName) || null,
        asTrimmedString(input.storageDirectory) || null,
        asTrimmedString(input.storagePath) || null,
        asTrimmedString(input.recipientEmail) || null,
        typeof input.errorMessage === 'string' ? input.errorMessage : null,
        JSON.stringify(input.metadata && typeof input.metadata === 'object' ? input.metadata : {}),
        generatedAt,
        sentAt,
      ]
    );

    return normalizeSessionGeneratedDocumentRow(result.rows[0]);
  }

  async function loadSessionGeneratedDocuments(queryable, sessionId = '') {
    const hasSessionFilter = Boolean(asTrimmedString(sessionId));
    const result = await queryable.query(
      `
        select *
        from session_generated_documents
        ${hasSessionFilter ? 'where session_id = $1' : ''}
        order by updated_at desc, created_at desc
      `,
      hasSessionFilter ? [sessionId] : []
    );

    return result.rows.map(normalizeSessionGeneratedDocumentRow);
  }

  async function upsertDocumentDeliveryLog(queryable, input) {
    const deliveryKey = createDocumentDeliveryLogKey(input);
    const result = await queryable.query(
      `
        insert into document_delivery_logs (
          id,
          delivery_key,
          program_id,
          session_id,
          document_id,
          stage,
          timing,
          channel,
          status,
          actor_role,
          note,
          recipient_count
        )
        values (
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          $7,
          $8,
          $9,
          $10,
          $11,
          $12
        )
        on conflict (delivery_key) do update
        set
          status = excluded.status,
          actor_role = excluded.actor_role,
          note = excluded.note,
          recipient_count = excluded.recipient_count,
          timing = excluded.timing
        returning *
      `,
      [
        typeof input.id === 'string' && input.id.trim() ? input.id.trim() : crypto.randomUUID(),
        deliveryKey,
        input.programId.trim(),
        input.sessionId.trim(),
        input.documentId.trim(),
        input.stage.trim(),
        typeof input.timing === 'string' && input.timing.trim() ? input.timing.trim() : null,
        input.channel.trim(),
        input.status.trim(),
        input.actorRole.trim(),
        typeof input.note === 'string' ? input.note.trim() || null : null,
        typeof input.recipientCount === 'number' ? input.recipientCount : null,
      ]
    );

    return normalizeDocumentDeliveryLogRow(result.rows[0]);
  }

  return {
    normalizeActivityActor,
    appendActivityLog,
    upsertSessionGeneratedDocument,
    loadSessionGeneratedDocuments,
    upsertDocumentDeliveryLog,
  };
}
