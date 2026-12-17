import fs from 'node:fs/promises';
import path from 'node:path';

import { appLogger } from '../../system/SwitchableLogger.ts';
import { REBUILT_FOLDERS } from '../rebuiltFolders.ts';
import { writeJson } from '../storage.ts';

export interface MigrationContext {
  home: string;
  legacyHome: string | null;
  log: (message: string) => void;
}

export interface Migration {
  version: number;
  name: string;
  run: (ctx: MigrationContext) => Promise<void>;
}

export interface VersionFile {
  format: number;
  app: string;
  since?: string;
  migrations: { version: number; name: string; at: string }[];
}

export interface MigrationReport {
  from: number;
  to: number;
  ran: string[];
  backup: string | null;
  failed?: { version?: number; error: string };
  newer?: boolean;
}

export interface MigrateOptions {
  home: string;
  legacyHome?: string | null;
  appVersion: string;
  migrations: Migration[];
  keepBackups?: number;
  log?: (message: string) => void;
}

export const versionFile = (home: string) => path.join(home, 'version.json');

// Why any other read error throws: guessing format 0 would run all migrations again (also on a newer folder).
export async function readVersion(home: string): Promise<VersionFile> {
  let v: Partial<VersionFile> | null = null;
  try {
    v = JSON.parse(await fs.readFile(versionFile(home), 'utf8'));
  } catch (err) {
    if (!(err instanceof SyntaxError) && !isMissing(err) && code(err) !== 'ENOTDIR') throw err;
  }
  return {
    format: Number.isInteger(v?.format) && v!.format! >= 0 ? v!.format! : 0,
    app: typeof v?.app === 'string' ? v.app : '',
    ...(typeof v?.since === 'string' ? { since: v.since } : {}),
    migrations: Array.isArray(v?.migrations) ? v.migrations : [],
  };
}

export function checkMigrations(migrations: Migration[]): void {
  migrations.forEach((m, i) => {
    if (m.version !== i + 1) throw new Error(`Migration ${m.name} has version ${m.version}, expected ${i + 1}`);
  });
}

export async function migrate(options: MigrateOptions): Promise<MigrationReport> {
  const log = options.log ?? ((m: string) => appLogger.info('migrations', 'migration.step', { message: m }));
  const report: MigrationReport = { from: 0, to: 0, ran: [], backup: null };
  try {
    return await run(options, log, report);
  } catch (err) {
    const error = message(err);
    log(`failed: ${error}`);
    return { ...report, failed: report.failed ?? { error } };
  }
}

async function run(
  options: MigrateOptions,
  log: (m: string) => void,
  report: MigrationReport,
): Promise<MigrationReport> {
  const { home, appVersion, migrations } = options;
  const legacyHome = options.legacyHome ?? null;
  checkMigrations(migrations);
  const latest = migrations.length;
  const version = await readVersion(home);
  report.from = report.to = version.format;

  if (version.format > latest) {
    log(`data folder has format ${version.format}, this app knows ${latest}: nothing to do`);
    return { ...report, newer: true };
  }

  const pending = migrations.filter((m) => m.version > version.format);
  if (pending.length === 0) {
    if (version.app !== appVersion) await writeJson(versionFile(home), { ...version, app: appVersion });
    return report;
  }

  // Why a new folder skips all migrations: it starts in the newest format. A folder we cannot read right now is
  // not new: it may hold data. The old folder only matters before v1 (the move).
  const folders = version.format === 0 && legacyHome && legacyHome !== home ? [home, legacyHome] : [home];
  const states = await Promise.all(folders.map(folderState));
  if (version.format === 0 && states.every((st) => st === 'new')) {
    const fresh: VersionFile = { format: latest, app: appVersion, since: appVersion, migrations: [] };
    await writeJson(versionFile(home), fresh);
    log(`new data folder: format ${latest} (app ${appVersion}), no migrations needed`);
    report.to = latest;
    return report;
  }

  try {
    report.backup = await backup(home, version.format, options.keepBackups ?? 5, log);
  } catch (err) {
    // Why stop: without a backup we do not touch the data. The next start tries again.
    const error = 'backup failed: ' + message(err);
    log(error);
    report.failed = { error };
    return report;
  }
  if (report.backup) log(`backup in ${report.backup}`);
  const ctx: MigrationContext = { home, legacyHome, log };
  for (const m of pending) {
    log(`v${m.version - 1} → v${m.version}: ${m.name}`);
    try {
      await m.run(ctx);
      // Why read again: a migration may have moved the whole folder in (v1).
      const now = await readVersion(home);
      now.format = m.version;
      now.app = appVersion;
      now.migrations.push({ version: m.version, name: m.name, at: new Date().toISOString() });
      await writeJson(versionFile(home), now).catch((err) => {
        throw new Error('version.json: ' + message(err));
      });
    } catch (err) {
      // Why stop and not throw: the next start tries again (migrations may run twice), and the app still opens.
      const error = message(err);
      log(`failed: ${error}`);
      report.failed = { version: m.version, error };
      break;
    }
    report.to = m.version;
    report.ran.push(m.name);
  }
  return report;
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

const NOT_DATA = new Set(['version.json', 'backups', '.DS_Store', ...REBUILT_FOLDERS]);

const code = (err: unknown) => (err as NodeJS.ErrnoException)?.code ?? '';
const isMissing = (err: unknown) => code(err) === 'ENOENT';
const ignored = (n: string) => NOT_DATA.has(n) || n.endsWith('.tmp');
// Why not NOT_DATA: a kid may be called "backups".
const ignoredInKids = (n: string) => n === '.DS_Store' || n.endsWith('.tmp');

// Why "unreadable" is never "new": something is there that may hold data.
async function folderState(folder: string): Promise<'new' | 'data' | 'unreadable'> {
  let names: string[];
  try {
    names = await fs.readdir(folder);
  } catch (err) {
    if (!isMissing(err)) return 'unreadable';
    // Why: missing, but a link is there, so it points to a disk that is not connected right now.
    return (await fs.lstat(folder).then(
      () => true,
      () => false,
    ))
      ? 'unreadable'
      : 'new';
  }
  for (const n of names) {
    if (ignored(n)) continue;
    if (n === 'kids') {
      try {
        if ((await fs.readdir(path.join(folder, n))).every(ignoredInKids)) continue;
      } catch {
        /* Why: a file or an unreadable kids/ may hold data. */
      }
    }
    return 'data';
  }
  return 'new';
}

async function backup(home: string, format: number, keep: number, log: (m: string) => void): Promise<string | null> {
  let names: string[];
  try {
    names = await fs.readdir(home);
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
  const items = names.filter((n) => n !== 'backups' && !REBUILT_FOLDERS.has(n) && !n.endsWith('.tmp'));
  if (items.length === 0) return null;
  const folder = path.join(home, 'backups', stamp() + '-v' + format);
  try {
    await fs.mkdir(folder, { recursive: true });
    // Why only files, folders and links: a socket or pipe cannot be copied and would block every backup.
    const copyable = async (src: string) => {
      const st = await fs.lstat(src);
      return st.isFile() || st.isDirectory() || st.isSymbolicLink();
    };
    for (const name of items)
      await fs.cp(path.join(home, name), path.join(folder, name), { recursive: true, filter: copyable });
  } catch (err) {
    // Why: no half copies (e.g. disk full).
    await fs
      .rm(folder, { recursive: true, force: true })
      .catch((e) => appLogger.warn('migrations', 'backup.cleanup.failed', {}, e));
    throw err;
  }
  // Why the catch: the new backup is there already, so a problem while deleting old ones must not stop the migrations.
  try {
    const all = (await fs.readdir(path.join(home, 'backups'))).filter((n) => n !== path.basename(folder)).sort();
    const oldOnesToKeep = keep - 1;
    for (const old of all.slice(0, Math.max(0, all.length - oldOnesToKeep))) {
      await fs.rm(path.join(home, 'backups', old), { recursive: true, force: true });
    }
  } catch (err) {
    log(`could not delete old backups: ${message(err)}`);
  }
  return folder;
}
