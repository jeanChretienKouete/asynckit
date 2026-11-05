import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest, json, read, readJSON, safePath, locked, transaction } from './fs.mjs';
import { ADAPTERS, ACTIONS, renderSkill, skillName, instructionBlock, extractBlock, setBlock, CONSTITUTION, PROJECT } from './render.mjs';

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const VERSION = JSON.parse(await fs.readFile(path.join(PACKAGE_ROOT, 'package.json'), 'utf8')).version;
export function validateAgents(agents) {
  if (!Array.isArray(agents) || !agents.length || agents.some(agent => !Object.hasOwn(ADAPTERS, agent))) throw new Error(`Choose one or more agents: ${Object.keys(ADAPTERS).join(', ')}.`);
  return [...new Set(agents)];
}
export async function config(root) {
  const result = await readJSON(root, '.asynckit/config.json', null);
  if (!result) throw new Error('Project is not initialized. Run asynckit init --agent <name>.');
  if (result.schemaVersion !== 1 || typeof result.kitVersion !== 'string' || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(result.kitVersion)) throw new Error('Unsupported AsyncKit configuration schema. Use a compatible kit version.');
  validateAgents(result.agents);
  return result;
}
async function managedFiles(agents) {
  const result = {};
  const file = (name, content) => { result[name] = { kind: 'file', content }; };
  for (const directory of ['src', 'bin']) {
    for (const name of (await fs.readdir(path.join(PACKAGE_ROOT, directory))).sort()) {
      const stat = await fs.lstat(path.join(PACKAGE_ROOT, directory, name));
      if (stat.isFile()) file(`.asynckit/${directory}/${name}`, await fs.readFile(path.join(PACKAGE_ROOT, directory, name), 'utf8'));
    }
  }
  file('.asynckit/package.json', json({ name: 'asynckit-project-runtime', version: VERSION, private: true, type: 'module' }));
  // Expose workflow paths independently of runtime internals, as referenced by skills.
  const assets = (await fs.stat(path.join(PACKAGE_ROOT, 'assets/workflows')).catch(() => null)) ? 'assets/workflows' : 'workflows';
  const workflowNames = await fs.readdir(path.join(PACKAGE_ROOT, assets));
  for (const action of [...ACTIONS, 'core']) if (!workflowNames.includes(`${action}.md`)) throw new Error(`Missing workflow ${action}.md in this CLI distribution. Run update from a complete AsyncKit package.`);
  for (const name of workflowNames.sort()) {
    if (name.endsWith('.md')) file(`.asynckit/workflows/${name}`, await fs.readFile(path.join(PACKAGE_ROOT, assets, name), 'utf8'));
  }
  for (const agent of agents) {
    const adapter = ADAPTERS[agent];
    for (const action of ACTIONS) {
      const name = skillName(action);
      file(`${adapter.skills}/${name}/SKILL.md`, renderSkill(action));
      if (adapter.commands) file(`${adapter.commands}/${name}.md`, `---\ndescription: Run AsyncKit ${action}.\n---\n\nRead \`.asynckit/workflows/${action}.md\` from the project root and follow it. User request: $ARGUMENTS\n`);
    }
    if (agent === 'cursor') file(adapter.instructions, `---\ndescription: AsyncKit project workflow\nalwaysApply: true\n---\n\n${instructionBlock()}\n`);
    else result[adapter.instructions] = { kind: 'block', content: instructionBlock() };
  }
  return result;
}
function allowedManagedPath(name, entry) {
  if (['.asynckit/config.json', '.asynckit/manifest.json', '.asynckit/lock'].includes(name)) return false;
  if (name === '.asynckit/package.json' || /^\.asynckit\/(src|bin)\/[^/]+\.mjs$/.test(name) || /^\.asynckit\/(assets\/)?workflows\/[^/]+\.md$/.test(name)) return entry.kind === 'file';
  for (const adapter of Object.values(ADAPTERS)) {
    if (name === adapter.instructions) return entry.kind === (name.endsWith('.mdc') ? 'file' : 'block');
    for (const action of ACTIONS) {
      if (name === `${adapter.skills}/${skillName(action)}/SKILL.md` || (adapter.commands && name === `${adapter.commands}/${skillName(action)}.md`)) return entry.kind === 'file';
    }
  }
  return false;
}
async function manifest(root) {
  const value = await readJSON(root, '.asynckit/manifest.json');
  if (value.schemaVersion !== 1 || !value.files || typeof value.files !== 'object' || Array.isArray(value.files)) throw new Error('Invalid managed-file manifest. Restore it before updating.');
  for (const [name, entry] of Object.entries(value.files)) {
    await safePath(root, name);
    if (!entry || !/^[a-f0-9]{64}$/.test(entry.hash) || !allowedManagedPath(name, entry)) throw new Error(`Invalid managed-file manifest entry: ${name}`);
  }
  return value;
}
async function prepare(root, desired, previous = {}) {
  const operations = [], conflicts = [], files = {};
  for (const name of [...new Set([...Object.keys(previous), ...Object.keys(desired)])].sort()) {
    const target = desired[name], before = previous[name];
    const current = await read(root, name, null);
    let owned = current;
    if ((target ?? before).kind === 'block') {
      try { owned = current === null ? null : extractBlock(current); }
      catch { conflicts.push(name); continue; }
    }
    const actualHash = owned === null ? null : digest(owned);
    const desiredHash = target ? digest(target.content) : null;
    if (target) files[name] = { kind: target.kind, hash: desiredHash };
    if (before && current !== null && actualHash !== before.hash) { conflicts.push(name); continue; }
    if (!before && owned !== null && actualHash !== desiredHash) { conflicts.push(name); continue; }
    if (!target) {
      if (current !== null) operations.push({ path: name, content: before.kind === 'block' ? setBlock(current, null) : null });
    } else {
      const content = target.kind === 'block' ? setBlock(current ?? '', target.content) : target.content;
      if (current !== content) operations.push({ path: name, content });
    }
  }
  return { operations, conflicts, files };
}
export async function init(root, agents) {
  agents = validateAgents(agents);
  await fs.mkdir(root, { recursive: true });
  return locked(root, async () => {
    if (await read(root, '.asynckit/config.json', null) !== null) throw new Error('AsyncKit is already initialized. Use asynckit update.');
    const prepared = await prepare(root, await managedFiles(agents));
    if (prepared.conflicts.length) throw new Error(`Initialization conflict; preserve or move these files first: ${prepared.conflicts.join(', ')}`);
    for (const [name, content] of [['.spec/constitution.md', CONSTITUTION], ['.spec/project.md', PROJECT]]) {
      if (await read(root, name, null) === null) prepared.operations.push({ path: name, content });
    }
    prepared.operations.push(
      { path: '.asynckit/config.json', content: json({ schemaVersion: 1, kitVersion: VERSION, agents }) },
      { path: '.asynckit/manifest.json', content: json({ schemaVersion: 1, kitVersion: VERSION, files: prepared.files }) },
    );
    await transaction(root, prepared.operations);
    return { version: VERSION, agents, written: prepared.operations.map(operation => operation.path) };
  });
}
export async function update(root, { agents, dryRun = false } = {}) {
  const operation = async () => {
    const currentConfig = await config(root);
    const installedVersion = currentConfig.kitVersion.split('-')[0].split('.').map(Number);
    const runningVersion = VERSION.split('-')[0].split('.').map(Number);
    const difference = installedVersion.map((part, index) => part - runningVersion[index]).find(value => value !== 0) ?? 0;
    if (difference > 0) throw new Error(`Refusing to downgrade AsyncKit ${currentConfig.kitVersion} with CLI ${VERSION}. Run the same or a newer kit version.`);
    const selected = agents === undefined ? currentConfig.agents : validateAgents(agents);
    const old = await manifest(root);
    const prepared = await prepare(root, await managedFiles(selected), old.files);
    const result = { version: VERSION, agents: selected, changes: prepared.operations.map(({ path: name, content }) => ({ path: name, action: content === null ? 'remove' : 'write' })), conflicts: prepared.conflicts, dryRun };
    if (dryRun) return result;
    if (prepared.conflicts.length) throw new Error(`Update conflict; no files changed: ${prepared.conflicts.join(', ')}. Preserve your edits elsewhere or restore these managed files, then retry.`);
    prepared.operations.push(
      { path: '.asynckit/config.json', content: json({ ...currentConfig, kitVersion: VERSION, agents: selected }) },
      { path: '.asynckit/manifest.json', content: json({ schemaVersion: 1, kitVersion: VERSION, files: prepared.files }) },
    );
    await transaction(root, prepared.operations);
    return result;
  };
  return dryRun ? operation() : locked(root, operation);
}
export async function doctor(root) {
  const currentConfig = await config(root), old = await manifest(root), issues = [];
  const expected = await managedFiles(currentConfig.agents);
  for (const name of Object.keys(expected)) if (!Object.hasOwn(old.files, name)) issues.push({ path: name, problem: 'missing manifest entry' });
  if (old.kitVersion !== currentConfig.kitVersion) issues.push({ path: '.asynckit/manifest.json', problem: 'configuration version mismatch' });
  for (const [name, entry] of Object.entries(old.files)) {
    let value = await read(root, name, null);
    if (entry.kind === 'block' && value !== null) {
      try { value = extractBlock(value); } catch { value = null; }
    }
    if (value === null || digest(value) !== entry.hash) issues.push({ path: name, problem: value === null ? 'missing' : 'modified' });
  }
  for (const name of ['.spec/constitution.md', '.spec/project.md']) if (await read(root, name, null) === null) issues.push({ path: name, problem: 'missing project context' });
  return { ok: issues.length === 0, version: currentConfig.kitVersion, agents: currentConfig.agents, issues };
}
