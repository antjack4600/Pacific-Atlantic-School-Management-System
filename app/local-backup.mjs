// Automated LocalFirestore JSON backups (no secrets, no network).
// Keeps timestamped copies of the store file in a backups directory and prunes old ones.
import { promises as fs } from 'node:fs';
import path from 'node:path';

export function backupFileName(date = new Date()) {
  const iso = date.toISOString().replace(/[:.]/g, '-');
  return `pasms-store-${iso}.json`;
}

export async function backupStoreFile({ sourceFile, backupDir, keep = 30, now = () => new Date() } = {}) {
  if (typeof sourceFile !== 'string' || !sourceFile) throw new Error('invalid-argument: sourceFile required');
  if (typeof backupDir !== 'string' || !backupDir) throw new Error('invalid-argument: backupDir required');
  const keepN = Number.isFinite(keep) && keep > 0 ? Math.floor(keep) : 30;
  await fs.mkdir(backupDir, { recursive: true });
  // Only back up when source exists.
  try { await fs.access(sourceFile); } catch { return { ok: false, reason: 'missing-source' }; }
  const when = typeof now === 'function' ? now() : (now instanceof Date ? now : new Date());
  const name = backupFileName(when);
  const dest = path.join(backupDir, name);
  await fs.copyFile(sourceFile, dest);
  await fs.chmod(dest, 0o600).catch(() => {});
  const entries = (await fs.readdir(backupDir))
    .filter((f) => f.startsWith('pasms-store-') && f.endsWith('.json'))
    .sort();
  const prune = entries.slice(0, Math.max(0, entries.length - keepN));
  await Promise.all(prune.map((f) => fs.unlink(path.join(backupDir, f)).catch(() => {})));
  return { ok: true, file: dest, kept: Math.min(entries.length, keepN), pruned: prune.length };
}

export function startBackupSchedule({ sourceFile, backupDir, keep = 30, intervalMs = 30 * 60 * 1000, now = () => new Date(), logger = console } = {}) {
  let timer = null;
  const run = async (reason = 'scheduled') => {
    try {
      const r = await backupStoreFile({ sourceFile, backupDir, keep, now });
      if (r.ok) logger.log?.(`[backup] ${reason} ok ${path.basename(r.file)}`);
      return r;
    } catch (e) {
      logger.warn?.(`[backup] ${reason} failed: ${e?.message || e}`);
      return { ok: false, reason: 'error', message: String(e?.message || e) };
    }
  };
  // initial backup (async, do not block startup)
  run('startup');
  timer = setInterval(() => { void run('interval'); }, intervalMs);
  timer.unref?.();
  return { run, stop() { if (timer) clearInterval(timer); timer = null; } };
}
