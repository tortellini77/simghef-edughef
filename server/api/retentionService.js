// Technical retention only. Training evidence/account retention needs its own
// legal-hold and archival decision; never infer inactivity from account creation.
export async function inspectTechnicalRetention(queryable) {
  const result = await queryable.query(`select
    (select count(*)::int from check_in_drafts where updated_at < now() - interval '30 days') as drafts,
    (select count(*)::int from activity_logs where occurred_at < now() - interval '12 months') as logs`);
  return result.rows[0];
}
export async function purgeTechnicalRetention(pool) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query("select pg_advisory_xact_lock(hashtext('simghef-technical-retention'))");
    const drafts = await client.query("delete from check_in_drafts where updated_at < now() - interval '30 days'");
    const logs = await client.query("delete from activity_logs where occurred_at < now() - interval '12 months'");
    await client.query('commit');
    return { drafts: drafts.rowCount, logs: logs.rowCount };
  } catch (error) { await client.query('rollback'); throw error; }
  finally { client.release(); }
}
