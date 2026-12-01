// migrations/runner.ts – Brings the data folder up to date when the app starts.
//
// The data folder remembers its format in version.json:
//   { "format": 2, "app": "1.0.0-alpha.3", "migrations": [{ "version": 1, "name": "…", "at": "…" }, …] }
//
// A new folder starts in the newest format: { "format": <latest>, "app": "…", "since": "…", "migrations": [] }.
// So a new install only ever runs the migrations of the versions that come after it.
//
// Every migration lifts the format by exactly one (v0 → v1, v1 → v2 …). At the start we look which
// migrations have not run yet and run them one after the other, before the window opens.
// migrate() never throws: a problem is logged and returned in the report, and the app opens anyway.
// Rules for a migration (see AGENTS.md):
//  - Once it is shipped, it never changes. A fix is a new migration.
//  - Running it twice must do no harm (the app can stop in the middle).
//  - Before it runs, the runner makes a backup in backups/.
//  - It gets a test with a folder in the old format (test/migrations.test.ts).

import fs from "node:fs/promises";
import path from "node:path";
import { writeJson } from "../storage.ts";

export interface MigrationContext {
  home: string; // the data folder, e.g. ~/.ibis-tutor
  legacyHome: string | null; // where older versions kept the data (null when IBIS_HOME is set)
  log: (message: string) => void;
}

export interface Migration {
  version: number; // the format after this migration
  name: string; // a short description, saved in version.json
  run: (ctx: MigrationContext) => Promise<void>;
}

export interface VersionFile {
  format: number;
  app: string; // the app that used the folder last
  since?: string; // the app that made the folder (only for folders made with versioning)
  waits?: number; // how many starts waited for an old folder that could not be read (see MAX_WAITS)
  migrations: { version: number; name: string; at: string }[];
}

export interface MigrationReport {
  from: number;
  to: number;
  ran: string[];
  backup: string | null;
  failed?: { version?: number; error: string }; // version: the migration that failed (none when the problem was elsewhere)
  newer?: boolean; // the folder comes from a newer app version: we leave it alone
}

export interface MigrateOptions {
  home: string;
  legacyHome?: string | null;
  appVersion: string;
  migrations: Migration[];
  keepBackups?: number;
  log?: (message: string) => void;
}

export const versionFile = (home: string) => path.join(home, "version.json");

// A missing or broken version.json means format 0 (a folder from before versioning, or no folder yet).
// A version.json that cannot be read right now throws: guessing format 0 would run all migrations again.
export async function readVersion(home: string): Promise<VersionFile> {
  let v: Partial<VersionFile> | null = null;
  try {
    v = JSON.parse(await fs.readFile(versionFile(home), "utf8"));
  } catch (err) {
    if (PASSING.has(code(err))) throw err;
  }
  return {
    format: Number.isInteger(v?.format) && v!.format! >= 0 ? v!.format! : 0,
    app: typeof v?.app === "string" ? v.app : "",
    ...(typeof v?.since === "string" ? { since: v.since } : {}),
    ...(Number.isInteger(v?.waits) ? { waits: v!.waits } : {}),
    migrations: Array.isArray(v?.migrations) ? v.migrations : [],
  };
}

// The list must be numbered 1, 2, 3 … without gaps. A mistake here is a bug in the app, not in the data.
export function checkMigrations(migrations: Migration[]): void {
  migrations.forEach((m, i) => {
    if (m.version !== i + 1) throw new Error(`Migration ${m.name} has version ${m.version}, expected ${i + 1}`);
  });
}

// Never throws: whatever goes wrong ends up in report.failed, and the app opens anyway.
export async function migrate(options: MigrateOptions): Promise<MigrationReport> {
  const log = options.log ?? ((m: string) => console.log("[migrations] " + m));
  const report: MigrationReport = { from: 0, to: 0, ran: [], backup: null };
  try {
    return await run(options, log, report);
  } catch (err) {
    const error = message(err);
    log(`failed: ${error}`);
    return { ...report, failed: report.failed ?? { error } };
  }
}

async function run(options: MigrateOptions, log: (m: string) => void, report: MigrationReport): Promise<MigrationReport> {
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
    if (version.app !== appVersion) await writeJson(versionFile(home), { ...version, app: appVersion }); // remember which app used the folder last
    return report;
  }

  // A folder we cannot read right now (no permission, a disk that is gone for a moment) may hold data.
  // Migrations would see it as empty and be marked as done, so we wait: the next start tries again.
  // The old folder only matters before v1 (the move); after that it is never read again.
  // A legacy folder with only backups/ or .DS_Store counts as new and stays where it is (nothing to move).
  const folders = version.format === 0 && legacyHome && legacyHome !== home ? [home, legacyHome] : [home];
  const states = await Promise.all(folders.map(folderState));
  // An old folder that stays unreadable (a link to a disk that is gone for good) must not block forever:
  // after MAX_WAITS starts we go on without it. The count is kept in version.json of the new folder.
  if (states[1] === "unreadable" && states[0] !== "unreadable") {
    const waits = (version.waits ?? 0) + 1;
    if (waits > MAX_WAITS) {
      log(`cannot read ${legacyHome} for ${MAX_WAITS} starts: going on without it`);
      states[1] = "new";
    } else {
      await writeJson(versionFile(home), { ...version, waits });
    }
  }
  const unreadable = folders.filter((_, i) => states[i] === "unreadable");
  if (unreadable.length > 0) {
    const error = `cannot read ${unreadable.join(", ")}: migrations wait for the next start`;
    log(error);
    report.failed = { error };
    return report;
  }

  // A new folder (first start, or the app was installed again without old data) is already in the newest
  // format. Only the migrations that come with later versions will ever run on it.
  if (version.format === 0 && states.every((st) => st === "new")) {
    const fresh: VersionFile = { format: latest, app: appVersion, since: appVersion, migrations: [] };
    await writeJson(versionFile(home), fresh);
    log(`new data folder: format ${latest} (app ${appVersion}), no migrations needed`);
    report.to = latest;
    return report;
  }

  // The old folder has data and the new one has none: v1 moves it. Clear what earlier starts put into the new
  // folder (the skills are copied in at every start, an empty kids/, the wait count), or v1 would think both have
  // data and keep the empty one. Backups found there go into the old folder first, so v1 brings them along.
  // There is nothing to back up in the new folder then; v1 moves the old one in one piece.
  if (version.format === 0 && states.length === 2 && states[0] === "new" && states[1] === "data") {
    if (await fs.access(path.join(home, "backups")).then(() => true, () => false)) {
      try {
        await fs.rename(path.join(home, "backups"), path.join(legacyHome!, "backups-" + stamp()));
      } catch (err) {
        const error = "cannot make room for the old folder: " + message(err);
        log(error);
        report.failed = { error };
        return report;
      }
    }
    for (const n of await fs.readdir(home).catch(() => [] as string[])) {
      await fs.rm(path.join(home, n), { recursive: true, force: true });
    }
  } else {
    try {
      report.backup = await backup(home, version.format, options.keepBackups ?? 5, log);
    } catch (err) {
      // Without a backup we do not touch the data. The next start tries again.
      const error = "backup failed: " + message(err);
      log(error);
      report.failed = { error };
      return report;
    }
  }
  if (report.backup) log(`backup in ${report.backup}`);
  const ctx: MigrationContext = { home, legacyHome, log };
  for (const m of pending) {
    log(`v${m.version - 1} → v${m.version}: ${m.name}`);
    try {
      await m.run(ctx);
      // A migration may have moved the whole folder in (v1), so we read the file again before each write.
      const now = await readVersion(home);
      now.format = m.version;
      now.app = appVersion;
      now.migrations.push({ version: m.version, name: m.name, at: new Date().toISOString() });
      await writeJson(versionFile(home), now).catch((err) => { throw new Error("version.json: " + message(err)); });
    } catch (err) {
      // Stop here. The next start tries again (migrations may run twice). The app still opens.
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

const MAX_WAITS = 5;
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");
const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

// Files that do not count as data: the version file itself, copies, the skills (copied in at every start),
// half-written files and what the Finder leaves behind.
const NOT_DATA = new Set(["version.json", "backups", "claude-plugin", ".DS_Store"]);

const code = (err: unknown) => (err as NodeJS.ErrnoException)?.code ?? "";
const isMissing = (err: unknown) => code(err) === "ENOENT";
// Errors that can go away by themselves (permissions fixed, a disk or network share comes back). Others (it is
// a file, a link loop) never do: such a folder holds no data we could read, and waiting would block for good.
const PASSING = new Set(["EACCES", "EPERM", "EIO", "EBUSY", "ETIMEDOUT", "ENOTCONN", "ESTALE", "ENXIO", "EAGAIN"]);
const ignored = (n: string) => NOT_DATA.has(n) || n.endsWith(".tmp");
const ignoredInKids = (n: string) => n === ".DS_Store" || n.endsWith(".tmp"); // a kid may be called "backups"

// "new": missing or no data yet (an empty kids/ from a folder the parents just chose counts as no data).
// "unreadable": it is there, but we cannot look inside right now, so it may hold data.
async function folderState(folder: string): Promise<"new" | "data" | "unreadable"> {
  let names: string[];
  try {
    names = await fs.readdir(folder);
  } catch (err) {
    if (PASSING.has(code(err))) return "unreadable";
    // Missing, but a link is there: it points to a disk that is not connected right now.
    if (isMissing(err) && (await fs.lstat(folder).then(() => true, () => false))) return "unreadable";
    return "new";
  }
  for (const n of names) {
    if (ignored(n)) continue;
    if (n === "kids") {
      try { if ((await fs.readdir(path.join(folder, n))).every(ignoredInKids)) continue; } catch { /* a file or unreadable: data */ }
    }
    return "data";
  }
  return "new";
}

// Copies the data folder to backups/<time>-v<format>/ (without older backups and the copied skills).
// Returns the backup folder, or null when there is nothing to back up yet.
async function backup(home: string, format: number, keep: number, log: (m: string) => void): Promise<string | null> {
  let names: string[];
  try { names = await fs.readdir(home); } catch (err) { if (isMissing(err)) return null; throw err; }
  const skip = new Set(["backups", "claude-plugin"]);
  const items = names.filter((n) => !skip.has(n) && !n.endsWith(".tmp"));
  if (items.length === 0) return null;
  const folder = path.join(home, "backups", stamp() + "-v" + format);
  try {
    await fs.mkdir(folder, { recursive: true });
    for (const name of items) await fs.cp(path.join(home, name), path.join(folder, name), { recursive: true });
  } catch (err) {
    await fs.rm(folder, { recursive: true, force: true }).catch(() => {}); // no half copies (e.g. disk full)
    throw err;
  }
  // Keep only the newest backups, so the folder does not grow forever. The new backup is there already,
  // so a problem while deleting old ones must not stop the migrations.
  try {
    const all = (await fs.readdir(path.join(home, "backups"))).filter((n) => n !== path.basename(folder)).sort();
    for (const old of all.slice(0, Math.max(0, all.length - (keep - 1)))) { // keep - 1 old ones plus the new one
      await fs.rm(path.join(home, "backups", old), { recursive: true, force: true });
    }
  } catch (err) {
    log(`could not delete old backups: ${message(err)}`);
  }
  return folder;
}
