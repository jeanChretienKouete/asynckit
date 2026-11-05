import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { digest, json, read, readJSON, safePath, write, locked, transaction } from './fs.mjs';
import { config } from './install.mjs';
import { STAGES, LAYERS, validateId, slugify, checkDocument, parseTasks, verificationVerdict } from './model.mjs';
import { specTemplate, PLAN, TASKS } from './render.mjs';

const now = () => new Date().toISOString();
const basePath = id => `.spec/changes/${validateId(id)}`;
async function selected(root, id) {
  await config(root);
  if (!id) id = (await readJSON(root, '.spec/active.json', null))?.id;
  if (!id) throw new Error('No active change. Run change new <title>, or change use <id>.');
  validateId(id);
  const base = basePath(id), state = await readJSON(root, `${base}/state.json`, null);
  if (!state) throw new Error(`Change ${id} does not exist.`);
  if (state.schemaVersion !== 1 || state.id !== id || !Array.isArray(state.checks) || !state.completed || typeof state.completed !== 'object' || Array.isArray(state.completed) || !Array.isArray(state.blockers) || !state.release || typeof state.release !== 'object') throw new Error(`Unsupported or invalid state for ${id}. Restore state.json before continuing.`);
  return { id, base, state };
}
async function save(root, change) {
  change.state.updatedAt = now();
  await write(root, `${change.base}/state.json`, json(change.state));
}
export async function createChange(root, title, { id = slugify(title) } = {}) {
  if (!title?.trim() || title.includes('\n')) throw new Error('Provide a nonempty single-line change title.');
  validateId(id);
  return locked(root, async () => {
    await config(root);
    const base = basePath(id);
    if (await read(root, `${base}/state.json`, null) !== null || await read(root, `.spec/archive/${id}/state.json`, null) !== null) throw new Error(`Change ID ${id} already exists. Use a distinct ID.`);
    for (const name of ['spec.md', 'plan.md', 'tasks.md', 'state.json']) {
      if (await read(root, `${base}/${name}`, null) !== null) throw new Error(`Change path ${base} already contains work. Preserve it before creating this change.`);
    }
    const state = { schemaVersion: 1, id, title: title.trim(), createdAt: now(), updatedAt: now(), completed: {}, requiredLayers: null, checks: [], tddException: null, blockers: [], release: { status: 'pending' } };
    await transaction(root, [
      { path: `${base}/spec.md`, content: specTemplate(title.trim()) },
      { path: `${base}/plan.md`, content: PLAN },
      { path: `${base}/tasks.md`, content: TASKS },
      { path: `${base}/state.json`, content: json(state) },
      { path: '.spec/active.json', content: json({ id }) },
    ]);
    return { id, path: base, next: 'specify' };
  });
}
export async function useChange(root, id) {
  return locked(root, async () => { const change = await selected(root, id); await write(root, '.spec/active.json', json({ id: change.id })); return { active: change.id }; });
}
export async function listChanges(root) {
  await config(root);
  const directory = await safePath(root, '.spec/changes');
  let entries;
  try { entries = await fs.readdir(directory, { withFileTypes: true }); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  const changes = [];
  for (const entry of entries.filter(entry => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    if (await read(root, `.spec/changes/${entry.name}/state.json`, null) === null) continue;
    const { state } = await selected(root, entry.name);
    changes.push({ id: state.id, title: state.title, updatedAt: state.updatedAt });
  }
  return changes;
}
const ignored = new Set(['.git', '.asynckit', '.spec', 'node_modules', '.cache', '.next', '.nuxt', '.turbo', '.venv', 'venv', 'dist', 'build', 'coverage', 'target', '__pycache__']);
export async function workspaceRevision(root) {
  const git = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '.'], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  let files = [];
  if (git.status === 0) files = [...new Set(git.stdout.split('\0').filter(Boolean))];
  else {
    const visit = async (directory = '') => {
      for (const entry of await fs.readdir(path.join(root, directory), { withFileTypes: true })) {
        if (ignored.has(entry.name)) continue;
        const name = directory ? `${directory}/${entry.name}` : entry.name;
        if (entry.isDirectory()) await visit(name); else files.push(name);
      }
    };
    await visit();
  }
  const pieces = [];
  for (const name of files.sort()) {
    if (name.split('/').some(part => ['.asynckit', '.spec', '.git', 'node_modules'].includes(part))) continue;
    const file = path.join(root, name);
    try {
      const info = await fs.lstat(file);
      if (info.isSymbolicLink()) pieces.push(`${name}\0link:${await fs.readlink(file)}`);
      else if (info.isFile()) pieces.push(`${name}\0${digest(await fs.readFile(file))}\0${info.mode & 0o111}`);
    } catch (error) { if (error.code === 'ENOENT') pieces.push(`${name}\0deleted`); else throw error; }
  }
  return digest(pieces.join('\n'));
}
async function context(root, change) {
  const docs = {};
  for (const name of ['spec', 'plan', 'tasks', 'verification']) docs[name] = await read(root, `${change.base}/${name}.md`, '');
  const guidance = (await read(root, '.spec/constitution.md', '')) + (await read(root, '.spec/project.md', ''));
  return { docs, guidance, revision: await workspaceRevision(root) };
}
function signature(stage, ctx) {
  const index = STAGES.indexOf(stage);
  const parts = [ctx.guidance, ctx.docs.spec];
  if (index >= 1) parts.push(ctx.docs.plan);
  if (index >= 2) parts.push(index === 2 ? ctx.docs.tasks.replace(/\[[xX ]\]/g, '[ ]') : ctx.docs.tasks);
  if (index >= 4) parts.push(ctx.revision, ctx.docs.verification);
  return digest(parts.join('\n\0\n'));
}
function evaluate(stage, change, ctx) {
  const index = STAGES.indexOf(stage);
  if (index < 0) throw new Error(`Unknown stage ${stage}. Choose: ${STAGES.join(', ')}.`);
  const errors = [...(change.state.blockers ?? []).map(blocker => `Unresolved blocker: ${blocker}`)];
  for (const previous of STAGES.slice(0, index)) {
    const record = change.state.completed[previous];
    if (!record || record.signature !== signature(previous, ctx)) errors.push(`Complete or refresh the ${previous} stage first.`);
  }
  errors.push(...checkDocument('spec', ctx.docs.spec));
  if (index >= 1) {
    errors.push(...checkDocument('plan', ctx.docs.plan));
    if (!change.state.requiredLayers?.length) errors.push('Declare relevant test layers with tests require.');
  }
  const tasks = parseTasks(ctx.docs.tasks);
  if (index >= 2 && !tasks.total) errors.push('tasks.md needs at least one actionable checkbox task.');
  if (index >= 3 && tasks.pending.length) errors.push(`${tasks.pending.length} implementation task(s) remain unfinished.`);
  if (index >= 4) {
    errors.push(...verificationVerdict(change.state, ctx.revision));
    const acceptance = [...new Set(ctx.docs.spec.match(/\bAC[1-9]\d*\b/g) ?? [])];
    if (!acceptance.length) errors.push('Assign stable AC1, AC2, … acceptance IDs in spec.md.');
    if (!ctx.docs.verification.trim() || acceptance.some(id => !new RegExp(`\\b${id}\\b`).test(ctx.docs.verification))) errors.push('Write verification.md with evidence for each acceptance ID.');
    if (!change.state.tddException) {
      const redGreen = change.state.checks.some((red, index) => red.status === 'failed' && red.redReason && !red.error && !red.timedOut && !red.sourceChanged && LAYERS.includes(red.layer) && change.state.checks.slice(index + 1).some(green => green.status === 'passed' && green.layer === red.layer && JSON.stringify(green.command) === JSON.stringify(red.command)));
      if (!redGreen) errors.push('Record a failing test followed by a passing test, or tests exception --reason <justification>.');
    }
  }
  if (stage === 'release') {
    const release = change.state.release;
    if (release.status === 'deferred') { if (!release.reason?.trim()) errors.push('Explain why release is deferred.'); }
    else if (release.status === 'deployed') {
      if (!release.approval?.trim() || !release.rollback?.trim() || !release.url) errors.push('Record release URL, actual approval reference, and rollback steps.');
      if (release.revision !== ctx.revision) errors.push('Release source is stale; verify and record the current deployment.');
      const smoke = [...change.state.checks].reverse().find(check => check.layer === 'smoke');
      if (!smoke || smoke.status !== 'passed' || smoke.revision !== ctx.revision || smoke.sourceChanged || smoke.finishedAt < release.recordedAt || change.state.checks.indexOf(smoke) < release.checksAtRecord) errors.push('Run a passing smoke check after recording this deployment.');
    } else errors.push('Release needs an approved deployment record or an explicit deferral.');
  }
  return [...new Set(errors)];
}
export async function gate(root, stage, id) {
  const change = await selected(root, id), ctx = await context(root, change);
  const errors = evaluate(stage, change, ctx);
  return { ok: errors.length === 0, stage, change: change.id, errors };
}
export async function advance(root, stage, id) {
  return locked(root, async () => {
    const change = await selected(root, id), ctx = await context(root, change), errors = evaluate(stage, change, ctx);
    if (errors.length) throw new Error(`Gate failed for ${stage}:\n- ${errors.join('\n- ')}`);
    for (const later of STAGES.slice(STAGES.indexOf(stage) + 1)) delete change.state.completed[later];
    change.state.completed[stage] = { at: now(), signature: signature(stage, ctx) };
    await save(root, change);
    return { change: change.id, completed: stage, next: STAGES[STAGES.indexOf(stage) + 1] ?? 'archive' };
  });
}
export async function status(root, id) {
  await config(root);
  if (!id && !(await readJSON(root, '.spec/active.json', null))?.id) return { active: null, next: 'specify' };
  if (!id) {
    const active = await readJSON(root, '.spec/active.json', null);
    if (active?.id) {
      validateId(active.id);
      const live = await read(root, `${basePath(active.id)}/state.json`, null);
      if (live === null && await read(root, `.spec/archive/${active.id}/state.json`, null) !== null) return { active: null, next: 'specify', notice: `Previous active change ${active.id} is already archived.` };
    }
  }
  const change = await selected(root, id), ctx = await context(root, change);
  let next = 'archive';
  for (const stage of STAGES) {
    if (change.state.completed[stage]?.signature !== signature(stage, ctx) || evaluate(stage, change, ctx).length) { next = stage; break; }
  }
  const verdict = verificationVerdict(change.state, ctx.revision);
  return { active: change.id, title: change.state.title, path: change.base, next, tasks: parseTasks(ctx.docs.tasks), evidenceStale: verdict.some(error => error.includes('stale')), blockers: change.state.blockers, checkCount: change.state.checks.length, checks: [...new Set(change.state.checks.map(check => check.layer))].map(layer => { const check = change.state.checks.findLast(check => check.layer === layer); return { layer, status: check.status, finishedAt: check.finishedAt, log: check.log }; }), release: change.state.release.status };
}
export async function setRequiredLayers(root, layers, id) {
  if (!Array.isArray(layers) || !layers.length || layers.some(layer => !LAYERS.includes(layer))) throw new Error(`Choose relevant layers: ${LAYERS.join(', ')}.`);
  return locked(root, async () => { const change = await selected(root, id); change.state.requiredLayers = [...new Set(layers)]; delete change.state.completed.verify; delete change.state.completed.release; await save(root, change); return { requiredLayers: change.state.requiredLayers }; });
}
export async function testException(root, reason, id) {
  if (!reason?.trim()) throw new Error('A substantive TDD exception reason is required.');
  return locked(root, async () => { const change = await selected(root, id); change.state.tddException = reason.trim(); delete change.state.completed.verify; delete change.state.completed.release; await save(root, change); return { tddException: change.state.tddException }; });
}
export async function setBlockers(root, blockers, id) {
  if (!Array.isArray(blockers) || blockers.some(value => !value.trim())) throw new Error('Blockers must be nonempty text.');
  return locked(root, async () => { const change = await selected(root, id); change.state.blockers = blockers; await save(root, change); return { blockers }; });
}
export async function runCheck(root, layer, command, { id, timeoutMs = 600000, onOutput, redReason } = {}) {
  if (![...LAYERS, 'smoke'].includes(layer)) throw new Error(`Unknown test layer: ${layer}.`);
  if (!Array.isArray(command) || !command.length || command.some(arg => typeof arg !== 'string') || !command[0]) throw new Error('Provide an executable and arguments after --.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 86400000) throw new Error('Timeout must be 1–86400000 milliseconds.');
  return locked(root, async () => {
    const change = await selected(root, id), before = await workspaceRevision(root), startedAt = now();
    let head = Buffer.alloc(0), tail = Buffer.alloc(0), bytes = 0, timedOut = false;
    const limit = 256 * 1024, headLimit = 64 * 1024, tailLimit = limit - headLimit;
    const result = await new Promise(resolve => {
      const child = spawn(command[0], command.slice(1), { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', shell: false });
      const capture = chunk => {
        onOutput?.(chunk);
        bytes += chunk.length;
        const needed = Math.max(0, headLimit - head.length);
        head = Buffer.concat([head, chunk.subarray(0, needed)]);
        const remaining = chunk.subarray(needed);
        if (remaining.length) {
          const combined = Buffer.concat([tail, remaining]);
          tail = combined.subarray(Math.max(0, combined.length - tailLimit));
        }
      };
      child.stdout.on('data', capture); child.stderr.on('data', capture);
      const stop = () => { try { process.platform === 'win32' ? child.kill('SIGKILL') : process.kill(-child.pid, 'SIGKILL'); } catch { /* Already exited. */ } };
      const interrupt = () => { timedOut = true; stop(); };
      process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt);
      const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
      let spawnError;
      child.on('error', error => { spawnError = error.message; });
      child.on('close', (exitCode, signal) => {
        clearTimeout(timer); process.removeListener('SIGINT', interrupt); process.removeListener('SIGTERM', interrupt);
        resolve({ exitCode: exitCode ?? 1, signal, ...(spawnError ? { error: spawnError } : {}) });
      });
    });
    const revision = await workspaceRevision(root), sourceChanged = before !== revision;
    const checkId = randomUUID(), log = `${change.base}/checks/${checkId}.log`;
    const check = { id: checkId, layer, command, ...(redReason ? { redReason } : {}), ...result, status: result.exitCode === 0 && !timedOut && !sourceChanged ? 'passed' : 'failed', startedAt, finishedAt: now(), revision, sourceChanged, timedOut, log };
    const output = head.toString() + (bytes > limit ? '\n[Middle output omitted; retaining first 64 KiB and last 192 KiB]\n' : '') + tail.toString();
    await write(root, log, output + (result.error ? `\n${result.error}\n` : ''));
    change.state.checks.push(check);
    if (layer !== 'smoke') delete change.state.completed.verify;
    delete change.state.completed.release;
    await save(root, change);
    return check;
  });
}
export async function deferRelease(root, reason, id) {
  if (!reason?.trim()) throw new Error('Provide the user-requested release deferral reason.');
  return locked(root, async () => { const change = await selected(root, id); change.state.release = { status: 'deferred', reason: reason.trim(), recordedAt: now() }; delete change.state.completed.release; await save(root, change); return change.state.release; });
}
export async function recordRelease(root, { url, approval, rollback, id }) {
  if (!approval?.trim() || !rollback?.trim()) throw new Error('Provide actual user approval reference and rollback instructions.');
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error('Provide a valid release URL.'); }
  if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error('Release URL must use HTTP or HTTPS.');
  return locked(root, async () => {
    const change = await selected(root, id), ctx = await context(root, change);
    const errors = evaluate('verify', change, ctx);
    if (errors.length || change.state.completed.verify?.signature !== signature('verify', ctx)) throw new Error(`Gate failed: complete current verification before recording a release. ${errors.join(' ')}`);
    change.state.release = { status: 'deployed', url, approval, rollback, revision: ctx.revision, checksAtRecord: change.state.checks.length, recordedAt: now() };
    delete change.state.completed.release;
    await save(root, change);
    return change.state.release;
  });
}
export async function archiveChange(root, { outcome = 'completed', reason, id } = {}) {
  if (!['completed', 'incomplete', 'cancelled'].includes(outcome)) throw new Error('Outcome must be completed, incomplete, or cancelled.');
  if (outcome !== 'completed' && !reason?.trim()) throw new Error('Explain why the change is incomplete or cancelled.');
  return locked(root, async () => {
    const change = await selected(root, id), ctx = await context(root, change);
    if (outcome === 'completed') {
      const errors = evaluate('release', change, ctx);
      if (change.state.completed.release?.signature !== signature('release', ctx)) errors.push('Complete the release stage (deployment or explicit deferral).');
      if (errors.length) throw new Error(`Archive gate failed:\n- ${errors.join('\n- ')}`);
    }
    const destination = `.spec/archive/${change.id}`;
    const target = await safePath(root, destination);
    try { await fs.lstat(target); throw new Error(`Archive ${change.id} already exists.`); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    for (const check of change.state.checks) check.log = `${destination}/checks/${path.basename(check.log)}`;
    change.state.outcome = outcome; change.state.archiveReason = reason ?? null; change.state.archivedAt = now();
    await save(root, change);
    const result = `# Outcome\n\n${outcome}. ${reason ?? ''}\n\nRelease: ${change.state.release.status}${change.state.release.url ? ` (${change.state.release.url})` : ''}.\n\n## Verification\n${change.state.checks.map(check => `- ${check.layer}: ${check.status}; ${check.finishedAt}; exit ${check.exitCode}. Log: checks/${check.id}.log`).join('\n') || 'No checks recorded.'}\n`;
    await write(root, `${change.base}/outcome.md`, result);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rename(await safePath(root, change.base), target);
    const active = await readJSON(root, '.spec/active.json', null);
    if (active?.id === change.id) await write(root, '.spec/active.json', json({ id: null }));
    return { id: change.id, outcome, path: destination };
  });
}
