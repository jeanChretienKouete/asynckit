import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify, validateId, checkDocument, parseTasks, verificationVerdict } from '../src/model.mjs';
import { renderSkill, ADAPTERS } from '../src/render.mjs';

test('change IDs reject traversal and remain stable for unicode titles', () => {
  assert.equal(slugify('Fix: CSV export!'), 'fix-csv-export');
  assert.equal(slugify('Café settings'), 'cafe-settings');
  for (const value of ['../bad', 'a/b', '.', '', '-bad', 'a--b']) assert.throws(() => validateId(value));
});
test('document gates require substantive sections rather than headings alone', () => {
  assert.ok(checkDocument('spec', '# Spec\n## Intent\n## Scope\n## Acceptance criteria\n').length);
  assert.ok(checkDocument('spec', '# Spec\n## Intent\nTODO\n## Scope\nTBD\n## Acceptance criteria\n- TODO\n').length);
  assert.deepEqual(checkDocument('spec', '# Spec\n## Intent\nFix export.\n## Scope\nExport only.\n## Acceptance criteria\n- AC1: Download a valid CSV.\n'), []);
});
test('task parser ignores examples inside code fences and counts unfinished tasks', () => {
  assert.deepEqual(parseTasks('- [x] T1 done\n- [ ] T2 next\n```md\n- [ ] example\n```'), { total: 2, complete: 1, pending: ['T2 next'] });
});
test('verification requires passing fresh evidence for each required test layer', () => {
  const revision = 'abc';
  const checks = [{ layer: 'unit', command: 'npm test', status: 'passed', exitCode: 0, revision, finishedAt: '2026-11-05T12:00:00Z' }];
  assert.deepEqual(verificationVerdict({ requiredLayers: ['unit'], checks }, revision), []);
  assert.ok(verificationVerdict({ requiredLayers: ['unit', 'e2e'], checks }, revision).length);
  assert.ok(verificationVerdict({ requiredLayers: ['unit'], checks }, 'changed').length);
  assert.ok(verificationVerdict({ requiredLayers: ['unit'], checks: [] }, revision).length);
});
test('all adapters share the same on-demand skill contract', () => {
  assert.deepEqual(Object.keys(ADAPTERS), ['codex', 'claude', 'opencode', 'cursor', 'dsh']);
  const skill = renderSkill('implement');
  assert.match(skill, /name: asynckit-implement/);
  assert.match(skill, /\.asynckit\/workflows\/implement\.md/);
  assert.ok(skill.length < 1800);
});

import { safePath, transaction } from '../src/fs.mjs';
import { temporary, put, get } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

test('filesystem paths reject escape attempts and transactions roll back earlier writes', async t => {
  const root = await temporary(t);
  for (const name of ['../outside', '/absolute', 'a/../b', 'a\\b', '.asynckit//config', './local']) await assert.rejects(safePath(root, name), /Unsafe/);
  await put(root, 'keep.txt', 'original');
  await mkdir(path.join(root, 'directory'));
  await assert.rejects(transaction(root, [{ path: 'keep.txt', content: 'changed' }, { path: 'directory', content: 'invalid' }]));
  assert.equal(await get(root, 'keep.txt'), 'original');
});
