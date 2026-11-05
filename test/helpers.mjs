import { mkdtemp, rm, mkdir, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
export const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function temporary(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'asynckit-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}
export async function put(root, name, value) {
  await mkdir(path.dirname(path.join(root, name)), { recursive: true });
  await writeFile(path.join(root, name), typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n');
}
export async function get(root, name) { return readFile(path.join(root, name), 'utf8'); }
export function cli(root, ...args) {
  return spawnSync(process.execPath, [path.join(source, 'bin/asynckit.mjs'), ...args], { cwd: root, encoding: 'utf8' });
}
export async function ready(root, id) {
  await put(root, `.spec/changes/${id}/spec.md`, '# Spec\n\n## Intent\nUsers can record items.\n\n## Scope\nCreate and list items.\n\n## Acceptance criteria\n- AC1: A saved item appears in the list.\n\n## Decisions\nNo unresolved blocking decisions.\n');
  await put(root, `.spec/changes/${id}/plan.md`, '# Plan\n\n## Approach\nUse the existing storage boundary.\n\n## Test strategy\nUnit validation; integration with storage; E2E for create/list.\n\n## Release\nDeploy the existing service; rollback to previous version.\n');
  await put(root, `.spec/changes/${id}/verification.md`, '# Verification\n\n## Acceptance evidence\nAC1: create/list regression assertion passes; see recorded checks.\n\n## Review\nNo unresolved findings.\n');
  await put(root, `.spec/changes/${id}/tasks.md`, '# Tasks\n\n- [x] T1: AC1 regression test, implementation, refactor, and verification.\n');
}

export const behaviorCommand = [process.execPath, '-e', "const assert=require('node:assert/strict');const fs=require('node:fs');assert.equal(JSON.parse(fs.readFileSync('product.json')).enabled,true)"];
