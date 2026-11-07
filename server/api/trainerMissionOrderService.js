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

  // Serialize SMTP with assignment changes on the session row.
  async function deliverOrder(job, send, recordAttempt) {
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('select id from training_sessions where id=$1 for update', [job.relatedSessionId]);
      const result = await client.query(
        `select o.*,trainer_mission_snapshot(o.session_id,o.trainer_user_id)=o.snapshot as valid
        from trainer_mission_orders o where o.id=$1 for update`,
        [job.metadata.trainerMissionOrderId],
      );
      const order = result.rows[0];
      const mail = await client.query('select status from outbound_mail_jobs where id=$1 for update', [
        job.id,
      ]);
      if (!order || !order.valid || order.revoked_at || mail.rows[0]?.status !== 'processing') {
        await client.query(
          "update outbound_mail_jobs set status='archived',processing_started_at=null where id=$1 and status<>'sent'",
          [job.id],
        );
        await client.query('commit');
        return null;
      }
      let saved;
      try {
        await send(client);
        saved = await recordAttempt(client, job, { status: 'sent' });
      } catch (error) {
        saved = await recordAttempt(client, job, { status: 'failed', errorMessage: String(error.message) });
      }
      await client.query(
        `update session_generated_documents set status=$2,sent_at=case when $2='sent' then now() else sent_at end,error_message=$3
        where id=$1`,
        [order.generated_document_id, saved.status, saved.errorMessage || null],
      );
      await client.query('commit');
      return saved;
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  }
  return { processPendingOrders, deliverOrder };
}
