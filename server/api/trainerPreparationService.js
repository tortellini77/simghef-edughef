import { getTrainerMissionState } from './trainerMissionService.js';
// Read-only pedagogical view. Identity fields used for matching never leave this service.
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const key = (value) =>
  text(value)
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
export function mergePedagogicalCandidates(registrations, roster) {
  const candidates = [];
  const cancelled=registrations.flatMap(registration=>(registration.participants || []).filter(participant=>participant && (registration.cancellation_status==='approved' || participant.cancellationStatus==='approved')));

  for (const registration of registrations) {
    if (registration.cancellation_status === 'approved') continue;
    for (const participant of registration.participants || []) {
      if (!participant || participant.cancellationStatus === 'approved') continue;
      if (
        !candidates.some(
          (p) =>
            key(p.email) &&
            key(p.email) === key(participant.email) &&
            key(p.firstName) === key(participant.firstName) &&
            key(p.lastName) === key(participant.lastName),
        )
      )
        candidates.push({
          ...participant,
          discipline: registration.profile?.discipline,
        });
    }
  }
  for (const entry of roster) {
    // A stale imported roster must not reintroduce a cancelled participant.
    // Ambiguous imported names are withheld; active registered namesakes remain.
    if(cancelled.some(p=>key(p.firstName)===key(entry.first_name)&&key(p.lastName)===key(entry.last_name)&&['role','site','service'].every(f=>!key(p[f])||!key(entry[f])||key(p[f])===key(entry[f]))))continue;

    // Never collapse two registrations or two roster homonyms. A roster entry
    // may supplement exactly one registered candidate when its identity agrees.
    const matches = candidates.filter(
      (p) =>
        !p.fromRoster &&
        key(p.firstName) === key(entry.first_name) &&
        key(p.lastName) === key(entry.last_name) &&
        ['role', 'site', 'service'].every(
          (f) => !key(p[f]) || !key(entry[f]) || key(p[f]) === key(entry[f]),
        ),
    );
    if (matches.length !== 1)
      candidates.push({
        firstName: entry.first_name,
        lastName: entry.last_name,
        role: entry.role,
        site: entry.site,
        service: entry.service,
        fromRoster: true,
      });
  }
  return candidates
    .filter((p) => text(p.firstName) || text(p.lastName))
    .sort(
      (a, b) =>
        key(a.lastName).localeCompare(key(b.lastName), 'fr') ||
        key(a.firstName).localeCompare(key(b.firstName), 'fr'),
    );
}
function selections(question, value) {
  if (question.kind !== 'multiple_choice')
    return text(value) ? [text(value)] : [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((v) => typeof v === 'string')
      ? [...new Set(parsed)]
      : [];
  } catch {
    return [];
  }
}
export function summarizePreTests(candidates, records) {
  let responses = 0,
    completed = 0,
    partial = 0,
    uninterpretable = 0,
    knowledgeCorrect = 0,
    knowledgeTotal = 0;
  const questions = new Map();
  for (const candidate of candidates) {
    const matches = records.filter((r) =>
      key(candidate.email)
        ? key(r.email) === key(candidate.email)
        : key(r.first_name) === key(candidate.firstName) &&
          key(r.last_name) === key(candidate.lastName),
    );
    // Ambiguous identities and old records without a server definition are unscored.
    if (matches.length !== 1) {
      if (matches.length) uninterpretable++;
      continue;
    }
    const record = matches[0],
      answers = record.pre_test_answers || {};
    if (!Object.keys(answers).length) continue;
    responses++;
    const definition = record.pre_test_definition;
    if (!definition?.questions?.length) {
      uninterpretable++;
      continue;
    }
    const visible = definition.questions.filter(
      (q) =>
        q.evaluationMode !== 'knowledge_check' ||
        !['medical', 'paramedical'].includes(q.audience) ||
        q.audience === record.discipline,
    );
    if(!visible.length){uninterpretable++;continue;}
    let filled = 0,
      invalid = false;
    for (const q of visible) {
      const values = selections(q, answers[q.id]);
      if (values.length) filled++;
      if (
        q.kind !== 'text' &&
        values.some((v) => !q.options?.some((o) => o.value === v))
      )
        invalid = true;
    }
    if (invalid) {
      uninterpretable++;
      continue;
    }
    if (
      visible.filter((q) => q.required).every((q) => text(answers[q.id])) &&
      answers.completed === 'yes'
    )
      completed++;
    else if (filled) partial++;
    for (const q of visible.filter(
      (q) => q.evaluationMode === 'knowledge_check' && q.kind !== 'text',
    )) {
      const expected = [
        ...new Set(
          q.correctOptionValues?.length
            ? q.correctOptionValues
            : q.correctOptionValue
              ? [q.correctOptionValue]
              : [],
        ),
      ].sort();
      if (!expected.length) continue;
      const selected = selections(q, answers[q.id]).sort();
      const correct =
        expected.length === selected.length &&
        expected.every((v, i) => v === selected[i]);
      knowledgeTotal++;
      if (correct) knowledgeCorrect++;
      const id = JSON.stringify([q.id, q.prompt, expected]);
      const summary = questions.get(id) || {
        prompt: q.prompt,
        total: 0,
        correct: 0,
      };
      summary.total++;
      if (correct) summary.correct++;
      questions.set(id, summary);
    }
  }
  return {
    totalCandidates: candidates.length,
    responses,
    completed,
    partial,
    uninterpretable,
    knowledgePercent: knowledgeTotal
      ? Math.round((100 * knowledgeCorrect) / knowledgeTotal)
      : null,
    questions: [...questions.values()]
      .map((q) => ({
        prompt: q.prompt,
        percent: Math.round((100 * q.correct) / q.total),
      }))
      .sort((a, b) => a.percent - b.percent),
  };
}
export async function loadTrainerPreparation(pool, sessionId, loadTemplates) {
  const window = await pool.query(
    `select to_char(((coalesce(end_date,date)+end_time) at time zone 'Europe/Paris') at time zone 'Europe/Paris' + interval '3 months','YYYY-MM-DD"T"HH24:MI:SS') as expires,
    (coalesce(end_date,date)>date or start_time<end_time) as supported,
    now() < (((coalesce(end_date,date)+end_time)+interval '3 months') at time zone 'Europe/Paris') as active,
    to_char(s.date,'YYYY-MM-DD') as session_date,to_char(s.end_date,'YYYY-MM-DD') as end_date,to_char(s.start_time,'HH24:MI') as start_time,to_char(s.end_time,'HH24:MI') as end_time,p.questionnaire_overrides->'pre_test' as questionnaire_override,p.questionnaire_overrides->'pre_test'->>'sourceMode' as source_mode
    from training_sessions s join training_programs p on p.id=s.program_id where s.id=$1`,
    [sessionId],
  );
  const access = window.rows[0];
  if (
    !access?.supported ||
    getTrainerMissionState({
      date: access.session_date,
      endDate: access.end_date,
      startTime: access.start_time,
      endTime: access.end_time,
    }) === 'unknown'
  )
    return { state: 'end_unconfirmed' };
  if (!access.active) return { state: 'expired' };
  const templates = loadTemplates ? await loadTemplates(pool) : null;
  const definition =
    access.questionnaire_override?.definition ||
    templates?.candidateQuestionnaires?.pre_test;
  const questionnaireState =
    access.source_mode === 'url'
      ? 'external'
      : access.questionnaire_override?.isActive === false ||
          !definition?.enabled ||
          !definition?.questions?.length
        ? 'absent'
        : 'available';
  const [registrations, roster, records] = await Promise.all([
    pool.query(
      'select participants,profile,cancellation_status from registrations where session_id=$1',
      [sessionId],
    ),
    pool.query(
      'select first_name,last_name,role,site,service from check_in_session_candidate_roster where session_id=$1 order by sort_order,id',
      [sessionId],
    ),
    pool.query(
      'select first_name,last_name,email,discipline,pre_test_answers,pre_test_definition from check_in_records where session_id=$1',
      [sessionId],
    ),
  ]);
  const candidates = mergePedagogicalCandidates(
    registrations.rows,
    roster.rows,
  );
  return {
    state: 'available',
    questionnaireState,
    expiresAtLocal: access.expires,
    candidates: candidates.map((p) => ({
      firstName: text(p.firstName),
      lastName: text(p.lastName),
      role: text(p.role),
    })),
    summary: {
      ...summarizePreTests(candidates, records.rows),
      external: access.source_mode === 'url',
    },
  };
}
