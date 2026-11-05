import test from 'node:test';
import assert from 'node:assert/strict';
import { lstat, symlink, readFile } from 'node:fs/promises';
import path from 'node:path';
import { init, update, doctor } from '../src/install.mjs';
import { createChange, gate, advance, status, archiveChange, runCheck, setRequiredLayers, deferRelease } from '../src/lifecycle.mjs';
import { temporary, put, get, ready, behaviorCommand } from './helpers.mjs';

test('init installs only selected adapters and preserves existing project instructions', async t => {
  const root = await temporary(t);
  await put(root, 'AGENTS.md', '# My rules\nUse our conventions.\n');
  await init(root, ['codex']);
  assert.match(await get(root, 'AGENTS.md'), /^# My rules/);
  assert.match(await get(root, '.agents/skills/asynckit/SKILL.md'), /name: asynckit/);
  await assert.rejects(lstat(path.join(root, '.claude')));
  assert.equal((await doctor(root)).ok, true);
  await assert.rejects(init(root, ['codex']), /already initialized/i);
});
test('update dry run and local conflicts preserve all files and version metadata', async t => {
  const root = await temporary(t);
  await init(root, ['claude']);
  const before = await get(root, '.asynckit/manifest.json');
  await put(root, '.asynckit/workflows/plan.md', 'My local plan rules\n');
  const result = await update(root, { dryRun: true });
  assert.ok(result.conflicts.includes('.asynckit/workflows/plan.md'));
  assert.equal(await get(root, '.asynckit/manifest.json'), before);
  await assert.rejects(update(root), /conflict/i);
  assert.equal(await get(root, '.asynckit/workflows/plan.md'), 'My local plan rules\n');
  assert.equal(await get(root, '.asynckit/manifest.json'), before);
});
test('adapter changes preserve user text and project artifacts', async t => {
  const root = await temporary(t);
  await init(root, ['claude']);
  await put(root, 'CLAUDE.md', (await get(root, 'CLAUDE.md')) + '\nMy own addition.\n');
  await put(root, '.spec/constitution.md', 'My approved principles.\n');
  await update(root, { agents: ['codex', 'dsh'] });
  assert.match(await get(root, 'CLAUDE.md'), /My own addition/);
  assert.doesNotMatch(await get(root, 'CLAUDE.md'), /ASYNCKIT:START/);
  assert.equal(await get(root, '.spec/constitution.md'), 'My approved principles.\n');
  assert.match(await get(root, '.dsh/skills/asynckit-release/SKILL.md'), /asynckit-release/);
});
test('symlinked destinations cannot escape the project', async t => {
  const root = await temporary(t), outside = await temporary(t);
  await symlink(outside, path.join(root, '.agents'), 'dir');
  await assert.rejects(init(root, ['codex']), /symlink/i);
  await assert.rejects(lstat(path.join(outside, 'skills')));
});
test('workflow gates, actual test evidence, stale resume, and archive work together', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  await createChange(root, 'Item list', { id: 'item-list' });
  assert.equal((await gate(root, 'specify')).ok, false);
  await assert.rejects(advance(root, 'specify'), /gate/i);
  await ready(root, 'item-list');
  await advance(root, 'specify');
  await setRequiredLayers(root, ['unit']);
  await advance(root, 'plan');
  await advance(root, 'task');
  await advance(root, 'implement');
  await setRequiredLayers(root, ['unit']);
  assert.equal((await gate(root, 'verify')).ok, false);
  await put(root, 'product.json', { enabled: false });
  await runCheck(root, 'unit', behaviorCommand, { redReason: 'AC1: feature remains disabled' });
  await put(root, 'product.json', { enabled: true });
  await runCheck(root, 'unit', behaviorCommand);
  assert.equal((await gate(root, 'verify')).ok, true);
  await advance(root, 'verify');
  await put(root, 'product.mjs', 'export const changed = true;\n');
  const resumed = await status(root);
  assert.equal(resumed.next, 'verify');
  assert.equal(resumed.evidenceStale, true);
  await assert.rejects(archiveChange(root, { outcome: 'completed' }), /gate/i);
  await runCheck(root, 'unit', [process.execPath, '-e', 'process.exit(0)']);
  await advance(root, 'verify');
  await deferRelease(root, 'User requested code delivery only.');
  await advance(root, 'release');
  await archiveChange(root, { outcome: 'completed' });
  assert.match(await get(root, '.spec/archive/item-list/spec.md'), /AC1/);
  assert.equal((await status(root)).active, null);
});
test('failed commands cannot become successful verification evidence', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  await createChange(root, 'Failure');
  await setRequiredLayers(root, ['integration']);
  const result = await runCheck(root, 'integration', [process.execPath, '-e', 'process.exit(2)']);
  assert.equal(result.exitCode, 2);
  assert.equal((await gate(root, 'verify')).ok, false);
});

test('each adapter installs discoverable skill bundles and runnable standalone helpers', async t => {
  for (const agent of ['codex', 'claude', 'opencode', 'cursor', 'dsh']) {
    const root = await temporary(t);
    await init(root, [agent]);
    const folder = { codex: '.agents', claude: '.claude', opencode: '.opencode', cursor: '.cursor', dsh: '.dsh' }[agent];
    assert.match(await get(root, `${folder}/skills/asynckit/SKILL.md`), /\.asynckit\/workflows\/asynckit.md/);
    for (const action of ['specify', 'plan', 'task', 'implement', 'verify', 'release', 'archive']) {
      assert.match(await get(root, `${folder}/skills/asynckit-${action}/SKILL.md`), new RegExp(`name: asynckit-${action}`));
      assert.ok((await get(root, `.asynckit/workflows/${action}.md`)).length > 300);
    }
    if (agent === 'opencode') assert.match(await get(root, '.opencode/commands/asynckit-plan.md'), /\$ARGUMENTS/);
    assert.equal((await update(root, { dryRun: true })).changes.length, 0);
    assert.equal((await doctor(root)).ok, true);
  }
});

test('init collision is preflighted before modifying other project files', async t => {
  const root = await temporary(t);
  await put(root, '.claude/skills/asynckit-plan/SKILL.md', 'User skill, do not replace.');
  await assert.rejects(init(root, ['claude']), /conflict/i);
  assert.equal(await get(root, '.claude/skills/asynckit-plan/SKILL.md'), 'User skill, do not replace.');
  await assert.rejects(lstat(path.join(root, 'CLAUDE.md')));
  await assert.rejects(lstat(path.join(root, '.asynckit/config.json')));
});

test('safe update rejects edits inside managed blocks, preserves edits around them', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  const original = await get(root, 'AGENTS.md');
  await put(root, 'AGENTS.md', '# User preface\n' + original + '\nUser suffix.\n');
  await update(root);
  assert.match(await get(root, 'AGENTS.md'), /^# User preface/);
  await put(root, 'AGENTS.md', (await get(root, 'AGENTS.md')).replace('follow AsyncKit', 'follow custom rules'));
  await assert.rejects(update(root), /conflict/i);
  assert.match(await get(root, 'AGENTS.md'), /follow custom rules/);
});

test('tampered manifests and concurrent operations cannot mutate outside managed paths', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  await put(root, 'important.txt', 'Preserve this.');
  const manifest = JSON.parse(await get(root, '.asynckit/manifest.json'));
  manifest.files['important.txt'] = { kind: 'file', hash: 'a'.repeat(64) };
  await put(root, '.asynckit/manifest.json', manifest);
  await assert.rejects(update(root), /manifest entry/i);
  assert.equal(await get(root, 'important.txt'), 'Preserve this.');
  await put(root, '.asynckit/lock', '{}');
  await assert.rejects(update(root), /busy/);
});

test('changed requirements and unchecked tasks invalidate the right resume stages', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  await createChange(root, 'Resume', { id: 'resume' });
  await ready(root, 'resume');
  await setRequiredLayers(root, ['unit']);
  for (const stage of ['specify', 'plan', 'task', 'implement']) await advance(root, stage);
  await put(root, '.spec/changes/resume/tasks.md', '- [ ] T1: unfinished');
  assert.equal((await status(root)).next, 'task');
  await advance(root, 'task');
  assert.equal((await status(root)).next, 'implement');
  await assert.rejects(advance(root, 'implement'), /unfinished/);
  await put(root, '.spec/changes/resume/spec.md', (await get(root, '.spec/changes/resume/spec.md')) + '\nChanged requirement.\n');
  assert.equal((await status(root)).next, 'specify');
});

test('timeouts, missing executables, source-changing checks and noisy logs retain honest evidence', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  await createChange(root, 'Check failures', { id: 'check-failures' });
  const timed = await runCheck(root, 'unit', [process.execPath, '-e', 'setInterval(()=>{},1000)'], { timeoutMs: 100 });
  assert.equal(timed.timedOut, true);
  assert.equal(timed.status, 'failed');
  const missing = await runCheck(root, 'unit', ['asynckit-this-command-does-not-exist']);
  assert.equal(missing.status, 'failed');
  assert.ok(missing.error);
  const mutating = await runCheck(root, 'unit', [process.execPath, '-e', "require('node:fs').writeFileSync('new-source.txt','changed')"]);
  assert.equal(mutating.sourceChanged, true);
  assert.equal(mutating.status, 'failed');
  const noisy = await runCheck(root, 'unit', [process.execPath, '-e', "console.log('x'.repeat(300000));console.log('FINAL DIAGNOSTIC')"]);
  const log = await get(root, noisy.log);
  assert.ok(log.length < 263000);
  assert.match(log, /Middle output omitted/);
  assert.match(log, /FINAL DIAGNOSTIC/);
});

test('cancelled work archives without claiming verification or deleting other active changes', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  await createChange(root, 'One', { id: 'one' });
  await createChange(root, 'Two', { id: 'two' });
  await archiveChange(root, { id: 'one', outcome: 'cancelled', reason: 'User cancelled this experiment.' });
  assert.equal((await status(root)).active, 'two');
  const archived = JSON.parse(await get(root, '.spec/archive/one/state.json'));
  assert.equal(archived.outcome, 'cancelled');
  assert.deepEqual(archived.checks, []);
});

test('archive evidence paths remain readable and interrupted pointer cleanup is recoverable', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  await createChange(root, 'Recover', { id: 'recover' });
  await runCheck(root, 'unit', [process.execPath, '-e', 'console.log("actual evidence")']);
  await archiveChange(root, { outcome: 'cancelled', reason: 'User cancelled.' });
  const state = JSON.parse(await get(root, '.spec/archive/recover/state.json'));
  assert.match(await get(root, state.checks[0].log), /actual evidence/);
  await put(root, '.spec/active.json', { id: 'recover' });
  const recovered = await status(root);
  assert.equal(recovered.active, null);
  assert.match(recovered.notice, /already archived/);
});

test('unmarked setup failures cannot satisfy TDD and justified exceptions remain explicit', async t => {
  const root = await temporary(t);
  await init(root, ['codex']);
  await createChange(root, 'TDD evidence', { id: 'tdd-evidence' });
  await ready(root, 'tdd-evidence');
  await setRequiredLayers(root, ['unit']);
  for (const stage of ['specify', 'plan', 'task', 'implement']) await advance(root, stage);
  await runCheck(root, 'unit', [process.execPath, '-e', 'process.exit(1)']);
  await runCheck(root, 'unit', [process.execPath, '-e', 'process.exit(0)']);
  assert.match((await gate(root, 'verify')).errors.join(' '), /failing test/);
  const { testException } = await import('../src/lifecycle.mjs');
  await testException(root, 'Existing behavior is covered; this fixture exercises an explicit refactor exception.');
  assert.equal((await gate(root, 'verify')).ok, true);
});
