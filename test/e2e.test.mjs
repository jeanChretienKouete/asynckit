import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { cli, temporary, get, put, ready, behaviorCommand } from './helpers.mjs';

test('CLI initializes, runs standalone without a global install, verifies, and archives', async t => {
  const root = await temporary(t);
  let result = cli(root, 'init', '--agents', 'codex,cursor');
  assert.equal(result.status, 0, result.stderr);
  const local = (...args) => spawnSync(process.execPath, [path.join(root, '.asynckit/bin/asynckit.mjs'), ...args], { cwd: root, encoding: 'utf8' });
  assert.equal(local('doctor').status, 0);
  assert.equal(local('change', 'new', 'Demo', '--id', 'demo').status, 0);
  assert.equal(local('gate', 'specify').status, 1);
  await ready(root, 'demo');
  assert.equal(local('tests', 'require', 'unit').status, 0);
  for (const stage of ['specify', 'plan', 'task', 'implement']) {
    result = local('advance', stage);
    assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(local('tests', 'require', 'unit').status, 0);
  await put(root, 'product.json', { enabled: false });
  assert.equal(local('run', 'unit', '--red', 'AC1: disabled', '--', ...behaviorCommand).status, 1);
  await put(root, 'product.json', { enabled: true });
  result = local('run', 'unit', '--', ...behaviorCommand);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(local('advance', 'verify').status, 0);
  assert.equal(local('release', 'defer', '--reason', 'User deferred deployment.').status, 0);
  assert.equal(local('advance', 'release').status, 0);
  result = local('archive', '--outcome', 'completed');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(local('status', '--json').stdout).active, null);
  assert.match(await get(root, '.spec/archive/demo/state.json'), /completed/);
});
test('CLI reports actionable errors and never needs a model or network for initialization', async t => {
  const root = await temporary(t);
  assert.notEqual(cli(root, 'init').status, 0);
  assert.match(cli(root, 'init', '--agent', 'unknown').stderr, /codex.*claude.*opencode.*cursor.*dsh/s);
  assert.equal(cli(root, 'init', '--agent', 'dsh').status, 0);
  assert.equal(cli(root, 'update', '--dry-run').status, 0);
  assert.equal(cli(root, 'nonsense').status, 1);
});

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { cp, mkdir, rm, readFile, readdir } from 'node:fs/promises';
import { source } from './helpers.mjs';
const execute = promisify(execFile);

test('approved local release requires actual post-release HTTP health checks', async t => {
  const root = await temporary(t);
  assert.equal(cli(root, 'init', '--agent', 'claude').status, 0);
  assert.equal(cli(root, 'change', 'new', 'Release', '--id', 'release').status, 0);
  await ready(root, 'release');
  assert.equal(cli(root, 'tests', 'require', 'unit,integration,e2e').status, 0);
  for (const stage of ['specify', 'plan', 'task', 'implement']) assert.equal(cli(root, 'advance', stage).status, 0);
  await put(root, 'product.json', { enabled: false });
  assert.equal(cli(root, 'run', 'unit', '--red', 'AC1 fails', '--', ...behaviorCommand).status, 1);
  await put(root, 'product.json', { enabled: true });
  for (const layer of ['unit', 'integration', 'e2e']) assert.equal(cli(root, 'run', layer, '--', ...behaviorCommand).status, 0);
  assert.equal(cli(root, 'advance', 'verify').status, 0);
  assert.equal(cli(root, 'release', 'record', '--url', 'https://example.invalid').status, 1);
  let healthy = false;
  const server = createServer((request, response) => { response.writeHead(healthy ? 200 : 503); response.end(healthy ? 'ready' : 'unavailable'); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  assert.equal(cli(root, 'release', 'record', '--url', url, '--approval', 'Test fixture approval for local release', '--rollback', 'Stop fixture server').status, 0);
  assert.equal(cli(root, 'gate', 'release').status, 1);
  const smoke = [path.join(source, 'bin/asynckit.mjs'), 'run', 'smoke', '--', process.execPath, '-e', `fetch('${url}').then(async r=>{require('node:assert/strict').equal(r.status,200);require('node:assert/strict').equal(await r.text(),'ready')}).catch(e=>{console.error(e);process.exitCode=1})`];
  await assert.rejects(execute(process.execPath, smoke, { cwd: root }));
  assert.equal(cli(root, 'gate', 'release').status, 1);
  healthy = true;
  await execute(process.execPath, smoke, { cwd: root });
  const gateResult = cli(root, 'gate', 'release');
  assert.equal(gateResult.status, 0, gateResult.stdout + gateResult.stderr);
  assert.equal(cli(root, 'advance', 'release').status, 0);
  assert.equal(cli(root, 'archive').status, 0);
  const outcome = await get(root, '.spec/archive/release/outcome.md');
  assert.match(outcome, /deployed/);
  assert.match(outcome, /smoke: passed/);
});

test('a newer kit updates clean managed files and preserves project-owned documents', async t => {
  const root = await temporary(t), newer = await temporary(t);
  assert.equal(cli(root, 'init', '--agent', 'codex').status, 0);
  await put(root, '.spec/constitution.md', 'Keep my project constitution.');
  for (const directory of ['src', 'bin', 'assets']) await cp(path.join(source, directory), path.join(newer, directory), { recursive: true });
  const metadata = JSON.parse(await readFile(path.join(source, 'package.json'), 'utf8'));
  metadata.version = '1.1.0';
  await put(newer, 'package.json', metadata);
  await put(newer, 'assets/workflows/plan.md', (await get(newer, 'assets/workflows/plan.md')) + '\nUpdated guidance in v1.1.\n');
  const runNew = (...args) => spawnSync(process.execPath, [path.join(newer, 'bin/asynckit.mjs'), ...args], { cwd: root, encoding: 'utf8' });
  assert.equal(runNew('update', '--dry-run').status, 0);
  assert.equal(JSON.parse(await get(root, '.asynckit/config.json')).kitVersion, '1.0.0');
  const upgraded = runNew('update', '--agents', 'codex,cursor');
  assert.equal(upgraded.status, 0, upgraded.stderr);
  assert.equal(JSON.parse(await get(root, '.asynckit/config.json')).kitVersion, '1.1.0');
  assert.match(await get(root, '.asynckit/workflows/plan.md'), /Updated guidance/);
  assert.equal(await get(root, '.spec/constitution.md'), 'Keep my project constitution.');
  assert.equal(cli(root, 'update').status, 1, 'older CLI must not downgrade newer project files');
});

test('npm package installs offline and initialized projects survive removal of the installed package', async t => {
  const bundle = await temporary(t), prefix = await temporary(t), root = await temporary(t);
  const packed = spawnSync('npm', ['pack', '--pack-destination', bundle, '--json'], { cwd: source, encoding: 'utf8' });
  assert.equal(packed.status, 0, packed.stderr);
  const filename = JSON.parse(packed.stdout)[0].filename;
  const installed = spawnSync('npm', ['install', '--prefix', prefix, '--offline', '--ignore-scripts', '--no-audit', '--no-fund', path.join(bundle, filename)], { encoding: 'utf8' });
  assert.equal(installed.status, 0, installed.stderr);
  if (process.platform !== 'win32') {
    const shim = spawnSync(path.join(prefix, 'node_modules/.bin/asynckit'), ['--version'], { encoding: 'utf8' });
    assert.equal(shim.status, 0, shim.stderr);
    assert.equal(shim.stdout.trim(), '1.0.0');
  }
  const entry = path.join(prefix, 'node_modules/asynckit/bin/asynckit.mjs');
  const initialized = spawnSync(process.execPath, [entry, 'init', root, '--agents', 'codex,claude,opencode,cursor,dsh'], { encoding: 'utf8' });
  assert.equal(initialized.status, 0, initialized.stderr);
  await rm(path.join(prefix, 'node_modules'), { recursive: true });
  const local = (...args) => spawnSync(process.execPath, [path.join(root, '.asynckit/bin/asynckit.mjs'), ...args], { cwd: root, encoding: 'utf8' });
  assert.equal(local('doctor').status, 0);
  const updated = local('update', '--dry-run', '--json');
  assert.equal(updated.status, 0, updated.stderr);
  assert.deepEqual(JSON.parse(updated.stdout).changes, []);
});

test('standalone helper refuses to adopt local workflow edits as a trusted update', async t => {
  const root = await temporary(t);
  assert.equal(cli(root, 'init', '--agent', 'codex').status, 0);
  const before = await get(root, '.asynckit/manifest.json');
  await put(root, '.asynckit/workflows/plan.md', 'Locally customized plan; preserve it.\n');
  const localUpdate = spawnSync(process.execPath, [path.join(root, '.asynckit/bin/asynckit.mjs'), 'update'], { cwd: root, encoding: 'utf8' });
  assert.equal(localUpdate.status, 1);
  assert.match(localUpdate.stderr, /conflict/);
  assert.equal(await get(root, '.asynckit/manifest.json'), before);
});

test('archive growth does not increase the reported active workflow context', async t => {
  const root = await temporary(t);
  assert.equal(cli(root, 'init', '--agent', 'codex').status, 0);
  const before = JSON.parse(cli(root, 'context', '--json').stdout);
  await put(root, '.spec/archive/old/large-history.md', 'old history\n'.repeat(100000));
  const after = JSON.parse(cli(root, 'context', '--json').stdout);
  assert.deepEqual(after, before);
  assert.ok(after.startupCharacters > 0);
  assert.ok(Object.keys(after.characters).every(name => !name.includes('/archive/')));
});

test('CLI selects changes, persists blockers, and rejects misplaced arguments', async t => {
  const root = await temporary(t);
  assert.equal(cli(root, 'init', '--agent', 'codex').status, 0);
  assert.equal(cli(root, 'change', 'new', 'First', '--id', 'first').status, 0);
  assert.equal(cli(root, 'change', 'new', 'Second', '--id', 'second').status, 0);
  await put(root, '.spec/changes/manual-notes/spec.md', '# Existing human-authored notes; preserve them.');
  const listResult = cli(root, 'change', 'list', '--json');
  assert.equal(listResult.status, 0, listResult.stderr);
  const listed = JSON.parse(listResult.stdout);
  assert.deepEqual(listed.map(change => change.id), ['first', 'second']);
  assert.equal(cli(root, 'change', 'use', 'first').status, 0);
  assert.equal(JSON.parse(cli(root, 'resume', '--json').stdout).active, 'first');
  await ready(root, 'first');
  assert.equal(cli(root, 'blockers', 'add', 'Need user decision on retention.').status, 0);
  assert.equal(cli(root, 'advance', 'specify').status, 1);
  assert.equal(cli(root, 'blockers', 'clear').status, 0);
  assert.equal(cli(root, 'advance', 'specify').status, 0);
  assert.equal(cli(root, 'doctor', 'unexpected').status, 1);
  assert.equal(cli(root, 'status', '--timeout', '10').status, 1);
  assert.equal(cli(root, 'init', 'folder', '--path', root, '--agent', 'codex').status, 1);
  assert.equal(cli(root, 'gate', 'nonexistent').status, 1);
});
