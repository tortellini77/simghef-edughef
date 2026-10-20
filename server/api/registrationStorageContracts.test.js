import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const viteBin = path.join(projectRoot, 'node_modules/vite/bin/vite.js');

async function loadStorageModule() {
  return loadSourceModule('src/lib/storage.ts', 'simghef-registration-storage-');
}

async function loadAdminPageUtilsModule() {
  return loadSourceModule('src/components/admin/adminPageUtils.ts', 'simghef-admin-page-utils-');
}

async function loadSourceModule(entry, temporaryDirectoryPrefix) {
  const outputDirectory = await mkdtemp(path.join(projectRoot, 'node_modules', `.tmp-${temporaryDirectoryPrefix}`));
  const result = spawnSync(
    process.execPath,
    [viteBin, 'build', '--ssr', entry, '--outDir', outputDirectory, '--emptyOutDir'],
    {
      cwd: projectRoot,
      env: { ...process.env, VITE_SITE_VARIANT: 'simghef' },
      encoding: 'utf8',
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  return {
    module: await import(pathToFileURL(path.join(outputDirectory, `${path.basename(entry, '.ts')}.js`)).href),
    cleanup: () => rm(outputDirectory, { recursive: true, force: true }),
  };
}

test('FIAP completeness accepts completed typed answer objects and rejects an absent completion', async () => {
  const { module, cleanup } = await loadAdminPageUtilsModule();

  try {
    assert.equal(
      module.hasRequiredCheckInAnswers(
        { completed: 'oui', programObjectives: [], personalObjectives: [] },
        ['completed']
      ),
      true
    );
    assert.equal(
      module.hasRequiredCheckInAnswers(
        { programObjectiveResults: [], personalObjectiveResults: [] },
        ['completed']
      ),
      false
    );
  } finally {
    await cleanup();
  }
});

function createStorageWindow(initialValues = {}) {
  const values = new Map(Object.entries(initialValues));
  return {
    localStorage: {
      getItem(key) {
        return values.get(key) ?? null;
      },
      setItem(key, value) {
        values.set(key, String(value));
      },
      removeItem(key) {
        values.delete(key);
      },
    },
  };
}

async function withStorageWindow(initialValues, callback) {
  const hadWindow = Object.hasOwn(globalThis, 'window');
  const previousWindow = globalThis.window;
  globalThis.window = createStorageWindow(initialValues);

  try {
    const { module, cleanup } = await loadStorageModule();
    try {
      await callback(module);
    } finally {
      await cleanup();
    }
  } finally {
    if (hadWindow) {
      globalThis.window = previousWindow;
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
}

test('historical registrations retain valid statuses, explicit false, and participant identifiers after normalization', async () => {
  const registration = {
    id: 'registration-history-1',
    programId: 'program-history-1',
    sessionId: 'session-history-1',
    submittedAt: '2026-02-03T04:05:06.000Z',
    profile: { organization: 'ghef', discipline: 'medical', isManager: false, isIntern: false },
    requesterName: 'Marie Candidate',
    requesterEmail: 'marie@example.test',
    requesterPhone: '',
    requesterService: '',
    requesterSite: '',
    headValidationConfirmed: false,
    workflowStatus: 'pending_head_validation',
    participants: [
      {
        firstName: 'Marie',
        lastName: 'Candidate',
        email: 'marie@example.test',
        role: '',
        site: '',
        service: '',
        cancellationStatus: 'requested',
      },
      {
        firstName: 'Alex',
        lastName: 'Historique',
        email: 'alex@example.test',
        role: '',
        site: '',
        service: '',
        cancellationStatus: 'approved',
      },
    ],
  };

  await withStorageWindow(
    {
      simuweb_data_version: 'server-only-business-state-2026-04-30',
      simuweb_registrations: JSON.stringify([registration]),
    },
    async (storage) => {
      const [normalized] = storage.getRegistrations();

      assert.equal(normalized.id, registration.id);
      assert.equal(normalized.workflowStatus, 'pending_head_validation');
      assert.equal(normalized.headValidationConfirmed, false);
      assert.deepEqual(
        normalized.participants.map(({ email, cancellationStatus }) => ({ email, cancellationStatus })),
        [
          { email: 'marie@example.test', cancellationStatus: 'requested' },
          { email: 'alex@example.test', cancellationStatus: 'approved' },
        ]
      );

      storage.saveRegistrations([registration]);
      const confirmation = storage.confirmRegistration(registration.id);
      assert.equal(confirmation.registrations[0].id, registration.id);
      assert.equal(confirmation.registrations[0].workflowStatus, 'confirmed');
      assert.equal(confirmation.registrations[0].headValidationConfirmed, false);
    }
  );
});

test('historical FIAP answers retain their answer structures in the check-in draft', async () => {
  await withStorageWindow(
    {
      simuweb_data_version: 'server-only-business-state-2026-04-30',
      simuweb_checkin_draft: JSON.stringify({
        fiapStartAnswers: {
          completed: 'oui',
          programObjectives: ['Objectif programme'],
          personalObjectives: ['Objectif personnel'],
        },
        fiapEndAnswers: {
          completed: 'oui',
          programObjectiveResults: [{ label: 'Objectif programme', status: 'achieved' }],
          personalObjectiveResults: [{ label: 'Objectif personnel', status: 'partially_achieved' }],
          comments: '',
        },
      }),
    },
    async (storage) => {
      const draft = storage.getCheckInDraft();

      assert.deepEqual(draft.fiapStartAnswers, {
        completed: 'oui',
        programObjectives: ['Objectif programme'],
        personalObjectives: ['Objectif personnel'],
      });
      assert.deepEqual(draft.fiapEndAnswers, {
        completed: 'oui',
        programObjectiveResults: [{ label: 'Objectif programme', status: 'achieved' }],
        personalObjectiveResults: [{ label: 'Objectif personnel', status: 'partially_achieved' }],
        comments: undefined,
      });
    }
  );
});

test('historical user sessions receive the established participant fallback while explicit trainer roles remain unchanged', async () => {
  await withStorageWindow(
    {
      simuweb_user_session: JSON.stringify({
        userId: 'legacy-user',
        login: 'legacy',
        email: 'legacy@example.test',
        fullName: 'Compte historique',
      }),
    },
    async (storage) => {
      assert.deepEqual(storage.getUserSession(), {
        userId: 'legacy-user',
        login: 'legacy',
        email: 'legacy@example.test',
        fullName: 'Compte historique',
        accountRole: 'participant',
      });

      globalThis.window.localStorage.setItem(
        'simuweb_user_session',
        JSON.stringify({
          userId: 'trainer-user',
          login: 'trainer',
          email: 'trainer@example.test',
          fullName: 'Formateur individuel',
          accountRole: 'trainer',
        })
      );

      assert.equal(storage.getUserSession()?.accountRole, 'trainer');
    }
  );
});
