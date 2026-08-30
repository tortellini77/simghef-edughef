import { build } from 'esbuild';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const projectRoot = process.cwd();
const outputFile = path.join(projectRoot, 'server/db/seeds/001_seed_training_catalog.sql');
const bundledModuleFile = path.join(tmpdir(), `simghef-formations-seed-${Date.now()}.mjs`);

function sqlString(value) {
  if (value === undefined || value === null || value === '') {
    return 'null';
  }

  return `'${String(value).replaceAll("'", "''")}'`;
}

function sqlText(value) {
  return value === undefined || value === null ? "''" : sqlString(value);
}

function sqlInteger(value) {
  return Number.isInteger(value) ? String(value) : 'null';
}

function sqlTextArray(values = []) {
  if (!values.length) {
    return "'{}'::text[]";
  }

  return `array[${values.map(sqlString).join(', ')}]::text[]`;
}

function sqlJson(value) {
  return `${sqlString(JSON.stringify(value ?? null))}::jsonb`;
}

function programValues(program) {
  return `(
    ${sqlString(program.id)},
    ${sqlString(program.slug)},
    ${sqlString(program.title)},
    ${sqlText(program.shortDescription)},
    ${sqlString(program.heroImageUrl)},
    ${sqlString(program.reference)},
    ${sqlTextArray(program.publicTarget)},
    ${sqlTextArray(program.objectives)},
    ${sqlTextArray(program.content)},
    ${sqlTextArray(program.methodsAndTools)},
    ${sqlTextArray(program.evaluationMethods)},
    ${sqlTextArray(program.prerequisites)},
    ${sqlText(program.duration)},
    ${sqlText(program.pricingNote)},
    ${sqlString(program.price)},
    ${sqlString(program.inSituPricing)},
    ${sqlString(program.location)},
    ${sqlString(program.contactPhone)},
    ${sqlString(program.contactEmail)},
    ${sqlInteger(program.participantMin)},
    ${sqlInteger(program.participantMax)},
    ${sqlString(program.registrationDeadline)},
    ${sqlTextArray(program.registrationInstructions)},
    ${sqlTextArray(program.trainers)},
    ${sqlTextArray(program.pedagogicalManagers)},
    ${sqlString(program.accessibility)},
    ${sqlString(program.handicapContact)},
    ${sqlText(program.qualiopiScope)},
    ${sqlText(program.category)},
    ${sqlTextArray(program.subcategories)},
    ${sqlJson(program.documentAssignments)}
  )`;
}

function sessionValues(program, session) {
  return `(
    ${sqlString(session.id)},
    ${sqlString(program.id)},
    ${sqlString(session.date)}::date,
    ${sqlString(session.startTime)}::time,
    ${sqlString(session.endTime)}::time,
    ${sqlText(session.site)},
    ${sqlText(session.room)},
    ${sqlJson(session.seats)}
  )`;
}

await build({
  entryPoints: [path.join(projectRoot, 'src/data/formations.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundledModuleFile,
  logLevel: 'silent',
});

const { seedPrograms } = await import(pathToFileURL(bundledModuleFile));

const programIds = seedPrograms.map((program) => program.id);
const sessions = seedPrograms.flatMap((program) =>
  program.sessions.map((session) => ({ program, session }))
);

const sql = `-- Test seed generated from src/data/formations.ts.
-- It is safe to rerun while these remain demo/test formations.
-- Do not run this against production data without review.

begin;

insert into training_programs (
  id,
  slug,
  title,
  short_description,
  hero_image_url,
  reference,
  public_target,
  objectives,
  content,
  methods_and_tools,
  evaluation_methods,
  prerequisites,
  duration,
  pricing_note,
  price,
  in_situ_pricing,
  location,
  contact_phone,
  contact_email,
  participant_min,
  participant_max,
  registration_deadline,
  registration_instructions,
  trainers,
  pedagogical_managers,
  accessibility,
  handicap_contact,
  qualiopi_scope,
  category,
  subcategories,
  document_assignments
) values
${seedPrograms.map(programValues).join(',\n')}
on conflict (id) do update set
  slug = excluded.slug,
  title = excluded.title,
  short_description = excluded.short_description,
  hero_image_url = excluded.hero_image_url,
  reference = excluded.reference,
  public_target = excluded.public_target,
  objectives = excluded.objectives,
  content = excluded.content,
  methods_and_tools = excluded.methods_and_tools,
  evaluation_methods = excluded.evaluation_methods,
  prerequisites = excluded.prerequisites,
  duration = excluded.duration,
  pricing_note = excluded.pricing_note,
  price = excluded.price,
  in_situ_pricing = excluded.in_situ_pricing,
  location = excluded.location,
  contact_phone = excluded.contact_phone,
  contact_email = excluded.contact_email,
  participant_min = excluded.participant_min,
  participant_max = excluded.participant_max,
  registration_deadline = excluded.registration_deadline,
  registration_instructions = excluded.registration_instructions,
  trainers = excluded.trainers,
  pedagogical_managers = excluded.pedagogical_managers,
  accessibility = excluded.accessibility,
  handicap_contact = excluded.handicap_contact,
  qualiopi_scope = excluded.qualiopi_scope,
  category = excluded.category,
  subcategories = excluded.subcategories,
  document_assignments = excluded.document_assignments;

delete from training_sessions
where program_id in (${programIds.map(sqlString).join(', ')});

insert into training_sessions (
  id,
  program_id,
  date,
  start_time,
  end_time,
  site,
  room,
  seats
) values
${sessions.map(({ program, session }) => sessionValues(program, session)).join(',\n')}
on conflict (id) do update set
  program_id = excluded.program_id,
  date = excluded.date,
  start_time = excluded.start_time,
  end_time = excluded.end_time,
  site = excluded.site,
  room = excluded.room,
  seats = excluded.seats;

commit;
`;

await mkdir(path.dirname(outputFile), { recursive: true });
await writeFile(outputFile, sql);
await unlink(bundledModuleFile);

console.log(`Generated ${outputFile}`);
console.log(`${seedPrograms.length} programs, ${sessions.length} sessions`);
