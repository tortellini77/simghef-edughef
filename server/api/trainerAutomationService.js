// Scheduling is in Paris civil time. No missed historic session reminder is replayed.
export function createTrainerAutomationService({
  pool,
  queueOutboundMailJob,
  getPublicBaseUrl,
}) {
  async function prepare() {
    await pool.query(`insert into trainer_annual_reviews(trainer_user_id,year,opened_at)
      select u.id,extract(year from now() at time zone 'Europe/Paris')::int, make_date(extract(year from now() at time zone 'Europe/Paris')::int,1,15) at time zone 'Europe/Paris' from user_accounts u cross join trainer_portal_automation_state a
      where u.account_role='trainer' and (now() at time zone 'Europe/Paris')::date>=make_date(extract(year from now() at time zone 'Europe/Paris')::int,1,15)
      and (a.enabled_at at time zone 'Europe/Paris')::date<=make_date(extract(year from now() at time zone 'Europe/Paris')::int,1,15) on conflict do nothing`);
    const result =
      await pool.query(`select s.id as session_id,s.program_id,to_char(s.date,'YYYY-MM-DD') as date,to_char(coalesce(s.end_date,s.date),'YYYY-MM-DD') as end_date,s.start_time,s.end_time,p.title,u.id as user_id,u.full_name,u.email,
      (s.date-(now() at time zone 'Europe/Paris')::date)::int as days_until,
      ((now() at time zone 'Europe/Paris')::date-coalesce(s.end_date,s.date))::int as days_after,
      now()>=(coalesce(s.end_date,s.date)+s.end_time) at time zone 'Europe/Paris' as ended,
      extract(hour from now() at time zone 'Europe/Paris')::int as hour,
      exists(select 1 from trainer_session_feedback f where f.session_id=s.id and f.user_id=u.id) as answered,
      exists(select 1 from trainer_mission_orders o where o.session_id=s.id and o.trainer_user_id=u.id and revoked_at is null and confirmed_at is not null) as confirmed
      from training_session_trainers t join training_sessions s on s.id=t.session_id join training_programs p on p.id=s.program_id
      join user_accounts u on u.id=t.user_id and u.account_role='trainer' cross join trainer_portal_automation_state a
      where (coalesce(s.end_date,s.date)>s.date or s.start_time<s.end_time) and (s.date>= (a.enabled_at at time zone 'Europe/Paris')::date) and coalesce(s.end_date,s.date)>= (now() at time zone 'Europe/Paris')::date-7 and s.date<= (now() at time zone 'Europe/Paris')::date+30`);
    for (const row of result.rows) {
      let type;
      if ([30, 7].includes(row.days_until) && row.hour >= 9 && !row.confirmed)
        type = 'j' + row.days_until;
      else if (
        !row.answered &&
        row.days_after === 0 &&
        row.hour >= 18 &&
        row.ended
      )
        type = 'feedback';
      else if (!row.answered && row.days_after === 7 && row.hour >= 9)
        type = 'feedback-j7';
      if (!type) continue;
      if (
        type.startsWith('j') &&
        (
          await pool.query(
            "select 1 from outbound_mail_jobs where idempotency_key=$1 and status='sent'",
            [
              `trainer_session_reminder:${row.session_id}:${row.user_id}:${type.slice(1)}`,
            ],
          )
        ).rowCount
      )
        continue;
      const url =
        getPublicBaseUrl() +
        '/formateur/missions/' +
        encodeURIComponent(row.session_id);
      await queueOutboundMailJob(pool, {
        jobKind: 'trainer_session_reminder',
        recipientEmail: row.email,
        recipientName: row.full_name,
        subject: type.startsWith('feedback')
          ? `Votre bilan formateur — ${row.title}`
          : `Préparer votre mission — ${row.title}`,
        bodyText: `Bonjour ${row.full_name},\n\n${type.startsWith('feedback') ? 'Merci de compléter votre bilan de session.' : 'Votre mission approche : retrouvez les informations pratiques, votre ordre de mission, les supports et la préparation du groupe.'}\n\n${url}\n\nL’équipe SIMGHEF`,
        relatedUserId: row.user_id,
        relatedSessionId: row.session_id,
        relatedProgramId: row.program_id,
        idempotencyKey: `trainer:${row.user_id}:session:${row.session_id}:${row.date}:${row.end_date}:${row.start_time}:${row.end_time}:${type}`,
        metadata: {
          trainerAutomation: type,
          sessionDate: row.date,
          sessionEndDate: row.end_date,
          sessionStart: String(row.start_time),
          sessionEnd: String(row.end_time),
        },
      });
    }
    const annual = await pool.query(
      `select r.*,u.full_name,u.email, greatest(0,floor(((now() at time zone 'Europe/Paris')::date-(r.opened_at at time zone 'Europe/Paris')::date)/15))::int as reminder from trainer_annual_reviews r join user_accounts u on u.id=r.trainer_user_id and u.account_role='trainer' where r.status in ('draft','changes_requested') and r.year=extract(year from now() at time zone 'Europe/Paris') and extract(hour from now() at time zone 'Europe/Paris')>=9`,
    );
    for (const row of annual.rows)
      await queueOutboundMailJob(pool, {
        jobKind: 'trainer_session_reminder',
        recipientEmail: row.email,
        recipientName: row.full_name,
        subject: `Votre dossier formateur ${row.year}`,
        bodyText: `Bonjour ${row.full_name},\n\nVotre dossier annuel attend votre CV, votre autorisation d’activité et vos nouveaux diplômes, ou la confirmation de leur absence.\n\n${getPublicBaseUrl()}/formateur/dossier\n\nL’équipe SIMGHEF`,
        relatedUserId: row.trainer_user_id,
        idempotencyKey: `trainer:${row.trainer_user_id}:annual:${row.year}:${row.reminder}`,
        metadata: { trainerAutomation: 'annual', year: row.year },
      });
  }
  async function eligible(job) {
    if (job.jobKind !== 'trainer_session_reminder') return true;
    const type = job.metadata?.trainerAutomation;
    if (type === 'annual')
      return (
        (
          await pool.query(
            "select 1 from trainer_annual_reviews r join user_accounts u on u.id=r.trainer_user_id and u.account_role='trainer' where r.trainer_user_id=$1 and r.year=$2 and r.status in ('draft','changes_requested')",
            [job.relatedUserId, job.metadata.year],
          )
        ).rowCount > 0
      );
    const result = await pool.query(
      `select to_char(s.date,'YYYY-MM-DD') as date,to_char(coalesce(s.end_date,s.date),'YYYY-MM-DD') as end_date,s.start_time,s.end_time, (s.date-(now() at time zone 'Europe/Paris')::date)::int as days, ((now() at time zone 'Europe/Paris')::date-coalesce(s.end_date,s.date))::int as days_after,
      exists(select 1 from trainer_session_feedback f where f.session_id=s.id and f.user_id=t.user_id) as answered,
      exists(select 1 from trainer_mission_orders o where o.session_id=s.id and o.trainer_user_id=t.user_id and revoked_at is null and confirmed_at is not null) as confirmed
      from training_session_trainers t join training_sessions s on s.id=t.session_id join user_accounts u on u.id=t.user_id and u.account_role='trainer' where t.session_id=$1 and t.user_id=$2`,
      [job.relatedSessionId, job.relatedUserId],
    );
    const row = result.rows[0];
    if (!row) return false;
    if (type) {
      if (
        row.date !== job.metadata.sessionDate ||
        row.end_date !== job.metadata.sessionEndDate ||
        String(row.start_time) !== job.metadata.sessionStart ||
        String(row.end_time) !== job.metadata.sessionEnd
      )
        return false;
      return type.startsWith('feedback')
        ? !row.answered && row.days_after === (type === 'feedback' ? 0 : 7)
        : !row.confirmed && row.days === (type === 'j30' ? 30 : 7);
    }
    // Legacy reminders are still checked against the current assignment and date.
    return (
      !row.confirmed &&
      [30, 7].includes(Number(job.metadata?.reminderDays)) &&
      row.days === Number(job.metadata.reminderDays)
    );
  }
  return { prepare, eligible };
}
