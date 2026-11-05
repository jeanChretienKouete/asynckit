import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

export const digest = value => createHash('sha256').update(value).digest('hex');
export const json = value => JSON.stringify(value, null, 2) + '\n';
export async function read(root, relative, fallback) {
  const file = await safePath(root, relative);
  try { return await fs.readFile(file, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT' && fallback !== undefined) return fallback; throw error; }
}
export async function readJSON(root, relative, fallback) {
  const value = await read(root, relative, fallback === undefined ? undefined : '');
  if (!value && fallback !== undefined) return fallback;
  try { return JSON.parse(value); } catch { throw new Error(`Invalid JSON in ${relative}. Restore a valid file before continuing.`); }
}
export async function safePath(root, relative) {
  if (typeof relative !== 'string' || !relative || relative.includes('\\') || path.isAbsolute(relative) || relative.split('/').some(part => part === '..' || part === '.' || !part)) {
    throw new Error(`Unsafe project path: ${relative}`);
  }
  const base = path.resolve(root);
  // A user may deliberately choose a symlinked project root; descendants must stay inside it.
  let current = base;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    try {
      const stat = await fs.lstat(current);
      if (stat.isSymbolicLink()) throw new Error(`Refusing symlink destination: ${relative}`);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return current;
}
export async function write(root, relative, value) {
  const file = await safePath(root, relative);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.asynckit-${randomUUID()}`;
  try { await fs.writeFile(temporary, value, { flag: 'wx' }); await fs.rename(temporary, file); }
  finally { await fs.rm(temporary, { force: true }); }
}
export async function locked(root, operation) {
  const lock = await safePath(root, '.asynckit/lock');
  await fs.mkdir(path.dirname(lock), { recursive: true });
  let handle;
  try { handle = await fs.open(lock, 'wx'); }
  catch (error) { if (error.code === 'EEXIST') throw new Error('AsyncKit is busy (.asynckit/lock exists). If no command is running, remove the stale lock and retry.'); throw error; }
  try { await handle.writeFile(json({ pid: process.pid, startedAt: new Date().toISOString() })); return await operation(); }
  finally { await handle.close(); await fs.rm(lock, { force: true }); }
}
// Preflight callers before entering a transaction. Roll back completed file operations on I/O failure.
export async function transaction(root, operations) {
  const backups = [];
  try {
    for (const { path: relative, content } of operations) {
      const original = await read(root, relative, null);
      backups.push({ path: relative, content: original });
      if (content === null) await fs.rm(await safePath(root, relative), { force: true });
      else await write(root, relative, content);
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const { path: relative, content } of backups.reverse()) {
      try {
        if (content === null) await fs.rm(await safePath(root, relative), { force: true });
        else await write(root, relative, content);
      } catch (rollbackError) { rollbackErrors.push(rollbackError.message); }
    }
    if (rollbackErrors.length) error.message += ` Rollback needs attention: ${rollbackErrors.join('; ')}`;
    throw error;
  }
}
