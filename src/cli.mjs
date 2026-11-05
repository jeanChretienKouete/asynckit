import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline/promises';
import { init, update, doctor, VERSION } from './install.mjs';
import { ADAPTERS, ACTIONS, renderSkill, instructionBlock } from './render.mjs';
import { createChange, useChange, listChanges, status, gate, advance, setRequiredLayers, testException, setBlockers, runCheck, deferRelease, recordRelease, archiveChange } from './lifecycle.mjs';

export const HELP = `AsyncKit ${VERSION} — compact Spec Driven Development (Node.js 20.11+)\n\nUsage: asynckit <command> [options]\n\n  init [directory] --agents codex,claude,opencode,cursor,dsh\n  update [--agents names] [--dry-run]\n  doctor                         Check installed managed files\n  change new <title> [--id id]    Create and activate a change\n  change use <id> | change list\n  status | resume [--change id]  Find the next valid stage\n  gate <stage>                   Check a stage without changing state\n  advance <stage>                Record a passing stage, invalidate later stages\n  tests require unit,integration,e2e[,quality]\n  tests exception --reason text  Record a justified TDD exception\n  blockers add <text> | blockers clear\n  run <layer> [--red reason] [--timeout ms] [--verbose] -- <executable> [arguments...]\n  release defer --reason text\n  release record --url URL --approval reference --rollback steps\n  archive [--outcome completed|incomplete|cancelled] [--reason text]\n  context                        Show context sizes (not account usage)\n\nStages: specify, plan, task, implement, verify, release.\nOptions: --path directory, --change id, --json, --help, --version.\nInit prompts for adapters in an interactive terminal. No API calls or keys.\nLocal helper: node .asynckit/bin/asynckit.mjs <command>\nAgent workflows: /asynckit or /asynckit-<stage>; Codex: $asynckit[-<stage>].\n`;
const values = new Set(['path', 'agent', 'agents', 'id', 'change', 'reason', 'outcome', 'timeout', 'url', 'approval', 'rollback', 'red']);
const flags = new Set(['dry-run', 'json', 'help', 'version', 'verbose']);
function parse(argv) {
  const options = {}, positional = [];
  const separator = argv.indexOf('--');
  const rest = separator < 0 ? [] : argv.slice(separator + 1);
  const input = separator < 0 ? argv : argv.slice(0, separator);
  for (let index = 0; index < input.length; index++) {
    const argument = input[index];
    if (!argument.startsWith('--')) { positional.push(argument); continue; }
    const [key, ...inline] = argument.slice(2).split('=');
    if (!values.has(key) && !flags.has(key)) throw new Error(`Unknown option --${key}. Use --help.`);
    if (Object.hasOwn(options, key)) throw new Error(`Duplicate option --${key}.`);
    if (flags.has(key)) { if (inline.length) throw new Error(`--${key} does not take a value.`); options[key] = true; }
    else {
      const value = inline.length ? inline.join('=') : input[++index];
      if (value === undefined || value === '' || value.startsWith('--')) throw new Error(`--${key} needs a value.`);
      options[key] = value;
    }
  }
  return { options, positional, rest };
}
async function locate(start) {
  let current = path.resolve(start);
  while (true) {
    try { await fs.access(path.join(current, '.asynckit/config.json')); return current; } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const parent = path.dirname(current);
    if (parent === current) return path.resolve(start);
    current = parent;
  }
}
async function chooseAgents() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error(`Noninteractive init requires --agent or --agents: ${Object.keys(ADAPTERS).join(', ')}.`);
  const names = Object.keys(ADAPTERS);
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const reply = await prompt.question(`Choose adapters (comma-separated names or numbers):\n${names.map((name, index) => `${index + 1}. ${name}`).join('\n')}\n> `);
    return reply.split(',').map(value => value.trim()).map(value => /^\d+$/.test(value) ? names[Number(value) - 1] : value);
  } finally { prompt.close(); }
}
function selectedAgents(options) {
  if (options.agent && options.agents) throw new Error('Use either --agent or --agents.');
  const value = options.agents ?? options.agent;
  return value === undefined ? undefined : value.split(',').map(name => name.trim());
}
function allowed(options, names) {
  const accepted = new Set(['path', 'json', 'help', ...names]);
  for (const key of Object.keys(options)) if (!accepted.has(key)) throw new Error(`Option --${key} is not valid for this command.`);
}
function display(command, result, project) {
  switch (command) {
    case 'init': return `Initialized AsyncKit ${result.version} in ${project}.\nAdapters: ${result.agents.join(', ')}. Open this project in your agent and invoke ${result.agents.includes('codex') ? '$asynckit' : '/asynckit'}.`;
    case 'update': return `${result.dryRun ? 'Dry run' : 'Updated'} AsyncKit ${result.version}: ${result.changes.length} file change(s).${result.conflicts.length ? `\nConflicts (no files changed):\n${result.conflicts.join('\n')}` : ''}`;
    case 'doctor': return result.ok ? `AsyncKit ${result.version}: healthy (${result.agents.join(', ')}).` : result.issues.map(issue => `${issue.problem}: ${issue.path}`).join('\n');
    case 'run': return `${result.layer}: ${result.status} (exit ${result.exitCode}${result.timedOut ? ', timed out' : ''}${result.sourceChanged ? ', source changed' : ''}).\nLog: ${result.log}`;
    case 'gate': return result.ok ? `${result.stage}: gate passed.` : `${result.stage}: blocked.\n${result.errors.map(error => `- ${error}`).join('\n')}`;
    case 'advance': return `Completed ${result.completed}. Next: ${result.next}.`;
    case 'archive': return `${result.id}: archived as ${result.outcome}. ${result.path}`;
    case 'status': case 'resume': return !result.active ? `No active change. Next: specify.${result.notice ? `\n${result.notice}` : ''}` : `${result.active}: next ${result.next}. Tasks ${result.tasks.complete}/${result.tasks.total}.${result.evidenceStale ? ' Test evidence is stale.' : ''}${result.blockers.length ? `\nBlockers: ${result.blockers.join('; ')}` : ''}`;
    default: return JSON.stringify(result, null, 2);
  }
}
export async function main(argv, { stdout = process.stdout, stderr = process.stderr } = {}) {
  try {
    const { positional, options, rest } = parse(argv);
    if (options.version) { stdout.write(`${VERSION}\n`); return 0; }
    if (options.help || !positional.length) { stdout.write(HELP); return 0; }
    const [command, subcommand, ...tail] = positional;
    const project = path.resolve(options.path ?? (command === 'init' ? subcommand ?? process.cwd() : await locate(process.cwd())));
    const id = options.change;
    const single = new Set(['doctor', 'status', 'resume', 'update', 'archive', 'context']);
    if ((single.has(command) && subcommand) || (command !== 'run' && rest.length)) throw new Error(`Unexpected arguments for ${command}. Use --help.`);
    if (command === 'init' && options.path && subcommand) throw new Error('Choose a positional directory or --path, not both.');
    if (command === 'release' && tail.length) throw new Error('Use release options, not positional arguments.');
    if (command === 'change' && subcommand === 'list' && tail.length) throw new Error('Usage: change list');
    if (command === 'tests' && subcommand === 'exception' && tail.length) throw new Error('Usage: tests exception --reason text');
    if (command === 'blockers' && subcommand === 'clear' && tail.length) throw new Error('Usage: blockers clear');
    let result, exitCode = 0;
    switch (command) {
      case 'init':
        allowed(options, ['agent', 'agents']);
        if (tail.length || rest.length) throw new Error('Usage: init [directory] --agents names');
        result = await init(project, selectedAgents(options) ?? await chooseAgents());
        break;
      case 'update':
        allowed(options, ['agent', 'agents', 'dry-run']);
        if (subcommand) throw new Error('Use --path to select the project.');
        result = await update(project, { agents: selectedAgents(options), dryRun: Boolean(options['dry-run']) });
        exitCode = result.conflicts.length ? 1 : 0;
        break;
      case 'doctor':
        allowed(options, []); result = await doctor(project); exitCode = result.ok ? 0 : 1; break;
      case 'status': case 'resume':
        allowed(options, ['change']); result = await status(project, id); break;
      case 'change':
        allowed(options, ['id']);
        if (subcommand === 'new') result = await createChange(project, tail.join(' '), { id: options.id });
        else if (subcommand === 'use' && tail.length === 1) result = await useChange(project, tail[0]);
        else if (subcommand === 'list') result = await listChanges(project);
        else throw new Error('Usage: change new <title> [--id id] | change use <id> | change list');
        break;
      case 'gate': case 'advance':
        allowed(options, ['change']);
        if (!subcommand || tail.length) throw new Error(`Usage: ${command} <stage> [--change id]`);
        result = command === 'gate' ? await gate(project, subcommand, id) : await advance(project, subcommand, id);
        exitCode = result.ok === false ? 1 : 0;
        break;
      case 'tests':
        allowed(options, ['change', 'reason']);
        if (subcommand === 'require' && tail.length) result = await setRequiredLayers(project, tail.join(',').split(',').map(value => value.trim()), id);
        else if (subcommand === 'exception') result = await testException(project, options.reason, id);
        else throw new Error('Usage: tests require <layers> | tests exception --reason text');
        break;
      case 'blockers':
        allowed(options, ['change']);
        if (subcommand === 'clear') result = await setBlockers(project, [], id);
        else if (subcommand === 'add' && tail.length) {
          const current = await status(project, id);
          result = await setBlockers(project, [...current.blockers, tail.join(' ')], id);
        } else throw new Error('Usage: blockers add <text> | blockers clear');
        break;
      case 'run':
        allowed(options, ['change', 'timeout', 'red', 'verbose']);
        if (tail.length) throw new Error('Put executable and arguments after --.');
        result = await runCheck(project, subcommand, rest, { id, redReason: options.red, timeoutMs: options.timeout === undefined ? undefined : Number(options.timeout), onOutput: options.verbose ? chunk => stderr.write(chunk) : undefined });
        exitCode = result.status === 'passed' ? 0 : (result.exitCode || 1);
        break;
      case 'release':
        allowed(options, ['change', 'reason', 'url', 'approval', 'rollback', 'red']);
        if (subcommand === 'defer') result = await deferRelease(project, options.reason, id);
        else if (subcommand === 'record') result = await recordRelease(project, { id, url: options.url, approval: options.approval, rollback: options.rollback });
        else throw new Error('Usage: release defer --reason text | release record --url URL --approval reference --rollback steps');
        break;
      case 'archive':
        allowed(options, ['change', 'outcome', 'reason']); result = await archiveChange(project, { id, outcome: options.outcome, reason: options.reason }); break;
      case 'context': {
        allowed(options, ['change']);
        const current = await status(project, id);
        const count = async name => { try { return (await fs.readFile(path.join(project, name), 'utf8')).length; } catch (error) { if (error.code === 'ENOENT') return 0; throw error; } };
        const workflow = `.asynckit/workflows/${current.next === 'archive' ? 'archive' : current.next}.md`;
        const context = ['.spec/constitution.md', '.spec/project.md'];
        if (current.active) context.push(...['spec', 'plan', 'tasks'].map(name => `${current.path}/${name}.md`));
        const sizes = Object.fromEntries(await Promise.all(['.asynckit/workflows/core.md', workflow, ...context].map(async name => [name, await count(name)])));
        const startupCharacters = instructionBlock().length + ACTIONS.reduce((sum, action) => sum + renderSkill(action).split('description: ')[1].split('\n')[0].length, 0);
        result = { active: current.active, next: current.next, startupCharacters, characters: sizes, approximateTokens: Math.ceil((startupCharacters + Object.values(sizes).reduce((sum, value) => sum + value, 0)) / 4), note: 'Rough characters/4 estimate for these files only; excludes source, history, tool output, and archives. Not plan usage.' };
        break;
      }
      default: throw new Error(`Unknown command ${command}. Use --help.`);
    }
    stdout.write(options.json ? JSON.stringify(result) + '\n' : display(command, result, project) + '\n');
    return exitCode;
  } catch (error) { stderr.write(`AsyncKit: ${error.message}\n`); return 1; }
}
