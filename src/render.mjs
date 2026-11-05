export const ADAPTERS = {
  codex: { skills: '.agents/skills', instructions: 'AGENTS.md', invocation: '$asynckit' },
  claude: { skills: '.claude/skills', instructions: 'CLAUDE.md', invocation: '/asynckit' },
  opencode: { skills: '.opencode/skills', instructions: 'AGENTS.md', commands: '.opencode/commands', invocation: '/asynckit' },
  cursor: { skills: '.cursor/skills', instructions: '.cursor/rules/asynckit.mdc', invocation: '/asynckit' },
  dsh: { skills: '.dsh/skills', instructions: 'AGENTS.md', invocation: '/asynckit' },
};
export const ACTIONS = ['asynckit', 'specify', 'plan', 'task', 'implement', 'verify', 'release', 'archive'];
const descriptions = {
  asynckit: 'Take a product idea or coding change through spec, TDD, verification, and approved release; resume existing AsyncKit work.',
  specify: 'Define an AsyncKit change and acceptance criteria; bootstrap project guidance for an empty project.',
  plan: 'Design the implementation, test boundaries, and release approach for an AsyncKit specification.',
  task: 'Derive ordered, acceptance-linked TDD tasks from an AsyncKit specification and plan.',
  implement: 'Implement an AsyncKit task list using red-green-refactor and recorded test evidence.',
  verify: 'Verify an AsyncKit change against acceptance criteria and required test layers.',
  release: 'Prepare and perform an explicitly approved AsyncKit release, then check deployment health.',
  archive: 'Archive an AsyncKit change with its verified, incomplete, or cancelled outcome.',
};
export const skillName = action => action === 'asynckit' ? action : `asynckit-${action}`;
export function renderSkill(action) {
  return `---\nname: ${skillName(action)}\ndescription: ${descriptions[action]}\n---\n\nRead \`.asynckit/workflows/${action}.md\` from the project root and follow it for this request. Paths in that workflow are relative to the project root. Read only the referenced files needed for the current stage. Pass the user's request and any selected change ID through unchanged.\n`;
}
export const START = '<!-- ASYNCKIT:START -->';
export const END = '<!-- ASYNCKIT:END -->';
export function instructionBlock() {
  return `${START}\nFor product ideas and coding changes, follow AsyncKit. Load \`.asynckit/workflows/asynckit.md\` on demand. Start with \`node .asynckit/bin/asynckit.mjs status\`; read only the active change and relevant project guidance. Use spec → plan → tasks → TDD → verify → approved release → archive. Proceed on routine decisions; ask only for consequential unresolved choices. Record actual evidence, preserve user edits, and obtain approval before external or irreversible actions. Keep archives out of normal context.\n${END}`;
}
export function extractBlock(text) {
  const start = text.indexOf(START), end = text.indexOf(END);
  if (start < 0 && end < 0) return null;
  if (start < 0 || end < start || text.indexOf(START, start + START.length) >= 0 || text.indexOf(END, end + END.length) >= 0) throw new Error('Malformed or duplicate AsyncKit instruction markers.');
  return text.slice(start, end + END.length);
}
export function setBlock(text, block) {
  const existing = extractBlock(text);
  if (existing !== null) return text.replace(existing, block ?? '');
  return block === null ? text : `${text}${text && !text.endsWith('\n') ? '\n' : ''}${text ? '\n' : ''}${block}\n`;
}
export const CONSTITUTION = `# Constitution\n\nThese are initial AsyncKit defaults, not inferred product requirements. Amend when the user supplies lasting constraints.\n\n- Preserve user intent and existing project conventions. Ask only when an unresolved decision materially affects behavior, cost, data, or release risk.\n- Specify behavior before implementation. Use red-green-refactor by default; document justified exceptions.\n- Select meaningful unit, integration, and E2E tests by risk and changed boundaries. Report actual results.\n- Keep scope and artifacts concise. Obtain approval before external or irreversible actions.\n`;
export const PROJECT = `# Project brief\n\n## Product\nNot established. Populate from the user's request and repository evidence.\n\n## Stack and boundaries\nNot established. Record observed facts and label assumptions.\n\n## Commands\nInspect existing manifests and CI. Record actual setup, unit, integration, E2E, build, and release commands when established.\n\n## Conventions and constraints\nFollow existing guidance. Record lasting user choices here or in the constitution.\n`;
export function specTemplate(title) {
  return `# ${title}\n\n## Intent\n<!-- User, problem, desired outcome. -->\n\n## Scope\n<!-- Included behavior and explicit exclusions. -->\n\n## Acceptance criteria\n<!-- Stable IDs, e.g. AC1: observable behavior, including relevant failure cases. -->\n\n## Decisions\n<!-- Consequential choices, assumptions, and unresolved blockers; write None if there are none. -->\n`;
}
export const PLAN = '# Plan\n\n## Approach\n<!-- Chosen architecture, UX, data/API boundaries and dependencies as relevant. -->\n\n## Test strategy\n<!-- Relevant layers, commands, edge cases, and acceptance mapping. Explain omitted layers. -->\n\n## Release\n<!-- Target, configuration/migration needs, rollback and smoke checks; or justified deferral. -->\n';
export const TASKS = '# Tasks\n\n<!-- Ordered checkbox tasks tied to acceptance IDs. Include red/green/refactor, local verification and release preparation. Split independently verifiable slices. -->\n';
