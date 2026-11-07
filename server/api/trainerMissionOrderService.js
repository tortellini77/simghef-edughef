import crypto from 'node:crypto';

export function createTrainerMissionOrderService({
  pool,
  queueOutboundMailJob,
  buildTrainerMissionOrderPdfBuffer,
  getPublicBaseUrl,
}) {
  async function generateOrder(client, order) {
    const current = await client.query('select trainer_mission_snapshot($1,$2) = $3::jsonb as valid', [
      order.session_id,
      order.trainer_user_id,
      JSON.stringify(order.snapshot),
    ]);
    if (!current.rows[0]?.valid || order.revoked_at || order.generated_at) return;
    const pdf = await buildTrainerMissionOrderPdfBuffer(order.snapshot, order.version);
    const assetId = crypto.randomUUID();
    const documentId = crypto.randomUUID();
    const fileName = `ordre-mission-v${order.version}.pdf`;
    await client.query(
      `insert into uploaded_assets(id,storage_kind,document_visibility,file_name,mime_type,size_bytes,binary_data)
      values($1,'generated_document','admin_private',$2,'application/pdf',$3,$4)`,
      [assetId, fileName, pdf.length, pdf],
    );
    await client.query(
      `insert into session_generated_documents(id,program_id,session_id,scope_key,document_kind,status,
      uploaded_asset_id,file_name,recipient_email,generated_at)
      select $1,program_id,id,$2,'trainer_mission_order','queued',$3,$4,$5,now() from training_sessions where id=$6`,
      [
        documentId,
        `trainer:${order.trainer_user_id}:version:${order.version}`,
        assetId,
        fileName,
        order.snapshot.trainerEmail,
        order.session_id,
      ],
    );
    await queueOutboundMailJob(client, {
      jobKind: 'document_delivery',
      recipientEmail: order.snapshot.trainerEmail,
      recipientName: order.snapshot.trainerName,
      subject: `Ordre de mission — ${order.snapshot.programTitle}`,
      bodyText: `Bonjour ${order.snapshot.trainerName},\n\nVotre ordre de mission (version ${order.version}) est joint à cet e-mail.\nConsultez votre mission et confirmez sa prise en compte dans votre portail :\n${getPublicBaseUrl()}/formateur/missions/${encodeURIComponent(order.session_id)}`,
      relatedUserId: order.trainer_user_id,
      relatedSessionId: order.session_id,
      idempotencyKey: `trainer-mission-order:${order.id}`,
      metadata: {
        trainerMissionOrderId: order.id,
        generatedDocumentId: documentId,
        generatedAssetId: assetId,
        generatedFileName: fileName,
      },
    });
    await client.query(
      'update trainer_mission_orders set generated_document_id=$2,generated_at=now(),error_message=null where id=$1',
      [order.id, documentId],
    );
  }

  async function processPendingOrders(orderId = null) {
    const pending = await pool.query(
      `select id,session_id from trainer_mission_orders
      where version>0 and generated_at is null and revoked_at is null and ($1::text is null or id=$1)
      order by (error_message is not null), created_at limit 20`,
      [orderId],
    );
    for (const candidate of pending.rows) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const session = await client.query('select id from training_sessions where id=$1 for update', [
          candidate.session_id,
        ]);
        const result = await client.query('select * from trainer_mission_orders where id=$1 for update', [
          candidate.id,
        ]);
        if (session.rowCount && result.rowCount) await generateOrder(client, result.rows[0]);
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        await pool.query('update trainer_mission_orders set error_message=$2 where id=$1', [
          candidate.id,
          String(error.message).slice(0, 500),
        ]);
      } finally {
        client.release();
      }
    }
  }

  async function quarantineUncertainDeliveries(deadline) {
    await pool.query(
      `with uncertain as (
      update outbound_mail_jobs set status='failed', processing_started_at=null, next_attempt_at=null,
        error_message='Résultat de l’envoi incertain. Vérifiez le dossier Envoyés avant toute reprise.',
        metadata=metadata || '{"smtpDeliveryUnknown":true}'::jsonb
      where status='processing' and processing_started_at <= $1
        and metadata ? 'trainerMissionOrderId' and metadata ? 'smtpDeliveryStartedAt'
      returning metadata
    ) update session_generated_documents set status='failed',
        error_message='Résultat de l’envoi incertain. Vérification administrative requise.'
      where id in (select metadata->>'generatedDocumentId' from uncertain)`,
      [deadline],
    );
  }

  // Persist the delivery intent before opening the transaction. A process crash
  // cannot roll it back and make an accepted message eligible for automatic retry.
  async function deliverOrder(job, send, recordAttempt) {
    const client = await pool.connect();
    let transactionOpen = false;
    const attemptId = crypto.randomUUID();
    try {
      const intent = await client.query(
        `update outbound_mail_jobs
        set metadata=metadata || jsonb_build_object('smtpDeliveryStartedAt',now(),'smtpDeliveryAttemptId',$2::text),
            attempt_count=attempt_count+1,processing_started_at=now(),last_attempt_at=now()
        where id=$1 and status='processing' and not (metadata ? 'smtpDeliveryStartedAt') returning id`,
        [job.id, attemptId],
      );
      if (!intent.rowCount) return null;
      await client.query('begin');
      transactionOpen = true;
      await client.query('select id from training_sessions where id=$1 for update', [job.relatedSessionId]);
      const result = await client.query(
        `select o.*,trainer_mission_snapshot(o.session_id,o.trainer_user_id)=o.snapshot as valid
        from trainer_mission_orders o where o.id=$1 for update`,
        [job.metadata.trainerMissionOrderId],
      );
      const order = result.rows[0];
      const mail = await client.query(
        'select status,idempotency_key,metadata from outbound_mail_jobs where id=$1 for update',
        [job.id],
      );
      const row = mail.rows[0];
      if (
        !order ||
        !order.valid ||
        order.revoked_at ||
        row?.status !== 'processing' ||
        row.idempotency_key !== 'trainer-mission-order:' + order.id ||
        row.metadata.smtpDeliveryAttemptId !== attemptId
      ) {
        await client.query(
          `update outbound_mail_jobs set status='archived',processing_started_at=null,
          metadata=metadata-'smtpDeliveryStartedAt'-'smtpDeliveryAttemptId' where id=$1 and status<>'sent'`,
          [job.id],
        );
        await client.query('commit');
        transactionOpen = false;
        return null;
      }
      let failure;
      try {
        await send(client);
      } catch (error) {
        failure = error;
      }
      const definitelyRejected =
        failure &&
        (failure.smtpDefinitelyNotSent === true ||
          (Number.isInteger(failure.responseCode) && failure.responseCode >= 400) ||
          ['CONN', 'EHLO', 'HELO', 'STARTTLS', 'AUTH', 'MAIL FROM', 'RCPT TO'].includes(failure.command) ||
          ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EAUTH', 'EENVELOPE', 'EDNS'].includes(failure.code));
      let saved;
      if (failure && !definitelyRejected) {
        await client.query(
          `update outbound_mail_jobs set status='failed',processing_started_at=null,next_attempt_at=null,
          metadata=metadata || '{"smtpDeliveryUnknown":true}'::jsonb,
          error_message='Résultat de l’envoi incertain. Vérifiez le dossier Envoyés avant toute reprise.' where id=$1`,
          [job.id],
        );
        saved = { status: 'failed', errorMessage: 'Envoi incertain — vérification administrative requise.' };
      } else {
        saved = await recordAttempt(
          client,
          job,
          failure ? { status: 'failed', errorMessage: String(failure.message) } : { status: 'sent' },
        );
        await client.query(
          `update outbound_mail_jobs set metadata=metadata-'smtpDeliveryStartedAt'-'smtpDeliveryAttemptId'-'smtpDeliveryUnknown' where id=$1`,
          [job.id],
        );
      }
      await client.query(
        `update session_generated_documents set status=$2,
        sent_at=case when $2='sent' then now() else sent_at end,error_message=$3 where id=$1`,
        [order.generated_document_id, saved.status, saved.errorMessage || null],
      );
      await client.query('commit');
      transactionOpen = false;
      return saved;
    } catch (error) {
      if (transactionOpen) await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  }

  async function resolveDelivery(orderId, resolution, actor) {
    if (!['sent', 'not_sent'].includes(resolution)) {
      throw Object.assign(new Error('Choisissez le résultat vérifié de l’envoi.'), { statusCode: 400 });
    }
    const client = await pool.connect();
    try {
      await client.query('begin');
      const existing = await client.query('select session_id from trainer_mission_orders where id=$1', [
        orderId,
      ]);
      if (!existing.rowCount) throw Object.assign(new Error('Ordre introuvable.'), { statusCode: 404 });
      await client.query('select id from training_sessions where id=$1 for update', [
        existing.rows[0].session_id,
      ]);
      const orders = await client.query(
        `select *,snapshot=trainer_mission_snapshot(session_id,trainer_user_id) as valid
        from trainer_mission_orders where id=$1 for update`,
        [orderId],
      );
      const order = orders.rows[0];
      const jobs = await client.query(
        'select * from outbound_mail_jobs where idempotency_key=$1 for update',
        ['trainer-mission-order:' + orderId],
      );
      const job = jobs.rows[0];
      if (!job || job.status !== 'failed' || !job.metadata.smtpDeliveryStartedAt) {
        if (job?.metadata?.smtpDeliveryResolution?.resolution !== resolution) {
          throw Object.assign(
            new Error('Cet envoi ne nécessite plus de vérification. Actualisez les ordres.'),
            { statusCode: 409 },
          );
        }
      } else {
        if (resolution === 'not_sent' && (!order.valid || order.revoked_at)) {
          throw Object.assign(new Error('Cette affectation a changé. La reprise est refusée.'), {
            statusCode: 409,
          });
        }
        const status = resolution === 'sent' ? 'sent' : 'queued';
        const audit = { resolution, actor, at: new Date().toISOString() };
        await client.query(
          `update outbound_mail_jobs set status=$2,error_message=null,processing_started_at=null,
          next_attempt_at=case when $2='queued' then now() else null end,
          last_attempt_at=case when $2='sent' then now() else last_attempt_at end,
          metadata=(metadata-'smtpDeliveryStartedAt'-'smtpDeliveryAttemptId'-'smtpDeliveryUnknown')
            || jsonb_build_object('smtpDeliveryResolution',$3::jsonb,'smtpDeliveryResolutionHistory',
                 coalesce(metadata->'smtpDeliveryResolutionHistory','[]'::jsonb) || jsonb_build_array($3::jsonb))
          where id=$1`,
          [job.id, status, JSON.stringify(audit)],
        );
        await client.query(
          `update session_generated_documents set status=$2,error_message=null,
          sent_at=case when $2='sent' then now() else sent_at end where id=$1`,
          [order.generated_document_id, status],
        );
      }
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  }
  return { processPendingOrders, deliverOrder, quarantineUncertainDeliveries, resolveDelivery };
}
