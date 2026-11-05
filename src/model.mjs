export const STAGES = ['specify', 'plan', 'task', 'implement', 'verify', 'release'];
export const LAYERS = ['unit', 'integration', 'e2e', 'quality'];
export function validateId(id) {
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 80) throw new Error('Change ID must be 1–80 lowercase letters/digits with single hyphens.');
  return id;
}
export function slugify(title) {
  const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '');
  return validateId(slug);
}
export function withoutFences(text) { return text.replace(/^\s*(`{3,}|~{3,}).*\n[\s\S]*?^\s*\1\s*$/gm, ''); }
export function section(text, heading) {
  const lines = withoutFences(text).split('\n');
  const index = lines.findIndex(line => line.trim().toLowerCase() === `## ${heading}`.toLowerCase());
  if (index < 0) return '';
  const next = lines.findIndex((line, i) => i > index && /^#{1,2}\s/.test(line));
  return lines.slice(index + 1, next < 0 ? undefined : next).join('\n').replace(/<!--[\s\S]*?-->/g, '').trim();
}
export function checkDocument(kind, text) {
  const required = kind === 'spec' ? ['Intent', 'Scope', 'Acceptance criteria'] : ['Approach', 'Test strategy', 'Release'];
  return required.flatMap(name => {
    const body = section(text, name).replace(/^[\s*\->\[\]]+/gm, '').trim();
    return !body || /^(TODO|TBD|PENDING|UNKNOWN|<[^>]+>|\.\.\.)[.!]?$/i.test(body) ? [`${kind}.md: fill in ${name}.`] : [];
  });
}
export function parseTasks(text) {
  const entries = [...withoutFences(text).matchAll(/^\s*[-*] \[([ xX])\]\s+(.+)$/gm)];
  return { total: entries.length, complete: entries.filter(entry => entry[1].toLowerCase() === 'x').length, pending: entries.filter(entry => entry[1] === ' ').map(entry => entry[2]) };
}
export function verificationVerdict(state, revision) {
  const errors = [];
  if (!Array.isArray(state.requiredLayers) || !state.requiredLayers.length) return ['Declare relevant test layers with tests require.'];
  for (const layer of state.requiredLayers) {
    const latest = [...(state.checks ?? [])].reverse().find(check => check.layer === layer);
    if (!latest || latest.status !== 'passed' || latest.exitCode !== 0 || !latest.finishedAt) errors.push(`Run passing ${layer} checks.`);
    else if (latest.revision !== revision || latest.sourceChanged) errors.push(`${layer} evidence is stale; rerun it for the current source.`);
  }
  return errors;
}
