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

async function loadAdminSharedModule() {
  const outputDirectory = await mkdtemp(path.join(projectRoot, 'node_modules', '.tmp-admin-field-'));
  const result = spawnSync(
    process.execPath,
    [viteBin, 'build', '--ssr', 'src/components/admin/AdminShared.tsx', '--outDir', outputDirectory, '--emptyOutDir'],
    {
      cwd: projectRoot,
      env: { ...process.env, VITE_SITE_VARIANT: 'simghef' },
      encoding: 'utf8',
    }
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  return {
    module: await import(pathToFileURL(path.join(outputDirectory, 'AdminShared.js')).href),
    cleanup: () => rm(outputDirectory, { recursive: true, force: true }),
  };
}

test('Field forwards an optional placeholder without changing its controlled input contract', async () => {
  const { module, cleanup } = await loadAdminSharedModule();

  try {
    const changes = [];
    const props = {
      label: 'URL du formulaire externe',
      value: 'https://example.test/existing',
      placeholder: 'https://forms.office.com/...',
      onChange: (value) => changes.push(value),
      required: true,
      disabled: false,
    };
    const field = module.Field(props);
    const input = Children.toArray(field.props.children).find((child) => child.type === 'input');

    assert.ok(input);
    assert.equal(input.props.value, props.value);
    assert.equal(input.props.placeholder, props.placeholder);
    assert.equal(input.props.required, true);
    assert.equal(input.props.disabled, false);

    input.props.onChange({ target: { value: 'https://example.test/updated' } });
    assert.deepEqual(changes, ['https://example.test/updated']);
    assert.match(renderToStaticMarkup(createElement(module.Field, props)), /placeholder="https:\/\/forms\.office\.com\/\.\.\."/);

    const fieldWithoutPlaceholder = module.Field({
      label: 'Champ existant',
      value: 'valeur inchangée',
      onChange: () => {},
    });
    const inputWithoutPlaceholder = Children.toArray(fieldWithoutPlaceholder.props.children).find(
      (child) => child.type === 'input'
    );

    assert.equal(inputWithoutPlaceholder.props.placeholder, undefined);
    assert.doesNotMatch(
      renderToStaticMarkup(createElement(module.Field, { label: 'Champ existant', value: '', onChange: () => {} })),
      /placeholder=/
    );
  } finally {
    await cleanup();
  }
});
