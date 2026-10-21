import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { Children, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { pathToFileURL } from 'node:url';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadRegistrationJournalModule() {
  const outputDirectory = await mkdtemp(path.join(projectRoot, 'node_modules', '.tmp-registration-journal-'));

  try {
    const result = spawnSync(
      process.execPath,
      [
        viteBin,
        'build',
        '--ssr',
        'src/components/admin/RegistrationJournalSearchField.tsx',
        '--outDir',
        outputDirectory,
        '--emptyOutDir',
      ],
      {
        cwd: projectRoot,
        env: { ...process.env, VITE_SITE_VARIANT: 'simghef' },
        encoding: 'utf8',
      }
    );

    assert.equal(result.status, 0, result.stderr || result.stdout);
    return {
      module: await import(pathToFileURL(path.join(outputDirectory, 'RegistrationJournalSearchField.js')).href),
      cleanup: () => rm(outputDirectory, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(outputDirectory, { recursive: true, force: true });
    throw error;
  }
}

async function loadRegistrationJournalFilterModule() {
  const outputDirectory = await mkdtemp(path.join(projectRoot, 'node_modules', '.tmp-registration-journal-filter-'));

  try {
    const result = spawnSync(
      process.execPath,
      [
        viteBin,
        'build',
        '--ssr',
        'src/components/admin/registrationJournalFilter.ts',
        '--outDir',
        outputDirectory,
        '--emptyOutDir',
      ],
      {
        cwd: projectRoot,
        env: { ...process.env, VITE_SITE_VARIANT: 'simghef' },
        encoding: 'utf8',
      }
    );

    assert.equal(result.status, 0, result.stderr || result.stdout);
    return {
      module: await import(pathToFileURL(path.join(outputDirectory, 'registrationJournalFilter.js')).href),
      cleanup: () => rm(outputDirectory, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(outputDirectory, { recursive: true, force: true });
    throw error;
  }
}

function createTimelineEntry({
  id,
  programTitle,
  site,
  room,
  documentTitle,
  timingLabel,
  targetDate,
  channelStatus,
}) {
  return {
    id,
    program: { title: programTitle },
    session: { site, room },
    document: { title: documentTitle },
    timingLabel,
    assignment: { stage: 'before_training' },
    targetDate: targetDate ? new Date(`${targetDate}T12:00:00.000Z`) : null,
    channelStatuses: channelStatus ? { [channelStatus.channel]: channelStatus } : {},
  };
}

test('registration journal search field renders its controlled input and relays user input', async () => {
  const { module, cleanup } = await loadRegistrationJournalModule();

  try {
    const changes = [];
    const props = { value: 'convocation', onChange: (value) => changes.push(value) };
    const field = module.RegistrationJournalSearchField(props);
    const input = Children.toArray(field.props.children).find((child) => child.type === 'input');

    assert.ok(input);
    assert.equal(input.props.value, 'convocation');
    assert.equal(input.props.placeholder, 'Formation, document, site...');
    input.props.onChange({ target: { value: 'attestation' } });
    assert.deepEqual(changes, ['attestation']);
    assert.match(
      renderToStaticMarkup(createElement(module.RegistrationJournalSearchField, props)),
      /<input[^>]*placeholder="Formation, document, site\.\.\."[^>]*value="convocation"/
    );
  } finally {
    await cleanup();
  }
});

test('registration journal search filters production timeline entries without changing their order or other filters', async () => {
  const { module, cleanup } = await loadRegistrationJournalFilterModule();

  try {
    const entries = [
      createTimelineEntry({
        id: 'convocation',
        programTitle: 'Formation Gestion de crise',
        site: 'Hôpital Saint-Louis',
        room: 'Salle Atlas',
        documentTitle: 'Convocation participant',
        timingLabel: 'J-7',
        targetDate: '2030-01-10',
        channelStatus: { channel: 'email', status: 'sent', source: 'actual' },
      }),
      createTimelineEntry({
        id: 'attestation',
        programTitle: 'Facteurs humains',
        site: 'Clinique du Sud',
        room: 'Salle Horizon',
        documentTitle: 'Attestation de présence',
        timingLabel: 'Jour J',
        targetDate: '2030-01-11',
        channelStatus: { channel: 'pdf', status: 'generated', source: 'actual' },
      }),
    ];
    const filter = (filters) => module.filterDocumentTimelineEntries(entries, filters, '2030-01-10');

    assert.deepEqual(
      filter({ searchTerm: 'gestion de crise', channel: 'all', status: 'all', timing: 'all' }).map((entry) => entry.id),
      ['convocation']
    );
    assert.deepEqual(
      filter({ searchTerm: 'salle horizon', channel: 'all', status: 'all', timing: 'all' }).map((entry) => entry.id),
      ['attestation']
    );
    assert.deepEqual(
      filter({ searchTerm: 'hôpital', channel: 'all', status: 'all', timing: 'all' }).map((entry) => entry.id),
      ['convocation']
    );
    assert.deepEqual(filter({ searchTerm: 'hopital', channel: 'all', status: 'all', timing: 'all' }), []);
    assert.deepEqual(
      filter({ searchTerm: '', channel: 'all', status: 'all', timing: 'all' }).map((entry) => entry.id),
      ['convocation', 'attestation']
    );
    assert.deepEqual(
      filter({ searchTerm: 'formation', channel: 'email', status: 'sent', timing: 'today' }).map((entry) => entry.id),
      ['convocation']
    );
    assert.deepEqual(filter({ searchTerm: 'inconnu', channel: 'all', status: 'all', timing: 'all' }), []);
  } finally {
    await cleanup();
  }
});
