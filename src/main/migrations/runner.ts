// migrations/runner.ts – Brings the data folder up to date when the app starts.
//
// The data folder remembers its format in version.json:
//   { "format": 2, "app": "1.0.0-alpha.3", "migrations": [{ "version": 1, "name": "…", "at": "…" }, …] }
//
// Every migration lifts the format by exactly one (v0 → v1, v1 → v2 …). At the start we look which
// migrations have not run yet and run them one after the other, before the window opens.
// Rules for a migration (see AGENTS.md):
//  - Once it is shipped, it never changes. A fix is a new migration.
//  - Running it twice must do no harm (the app can stop in the middle).
//  - Before it runs, the runner makes a backup in backups/.
//  - It gets a test with a folder in the old format (test/migrations.test.ts).

import fs from "node:fs/promises";
import path from "node:path";
import { readJson, writeJson } from "../storage.ts";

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
  app: string;
  migrations: { version: number; name: string; at: string }[];
}

export interface MigrationReport {
  from: number;
  to: number;
  ran: string[];
  backup: string | null;
  failed?: { version: number; error: string };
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
export async function readVersion(home: string): Promise<VersionFile> {
  const v = await readJson<Partial<VersionFile> | null>(versionFile(home), null);
  return {
    format: Number.isInteger(v?.format) && v!.format! >= 0 ? v!.format! : 0,
    app: typeof v?.app === "string" ? v.app : "",
    migrations: Array.isArray(v?.migrations) ? v.migrations : [],
  };
}

// The list must be numbered 1, 2, 3 … without gaps. A mistake here is a bug in the app, not in the data.
export function checkMigrations(migrations: Migration[]): void {
  migrations.forEach((m, i) => {
    if (m.version !== i + 1) throw new Error(`Migration ${m.name} has version ${m.version}, expected ${i + 1}`);
  });
}

export async function migrate(options: MigrateOptions): Promise<MigrationReport> {
  const { home, appVersion, migrations } = options;
  const log = options.log ?? ((m: string) => console.log("[migrations] " + m));
  checkMigrations(migrations);
  const latest = migrations.length;
  const version = await readVersion(home);
  const report: MigrationReport = { from: version.format, to: version.format, ran: [], backup: null };

  if (version.format > latest) {
    log(`data folder has format ${version.format}, this app knows ${latest}: nothing to do`);
    return { ...report, newer: true };
  }

  const pending = migrations.filter((m) => m.version > version.format);
  if (pending.length > 0) {
    report.backup = await backup(home, version.format, options.keepBackups ?? 5);
    if (report.backup) log(`backup in ${report.backup}`);
  }
  const ctx: MigrationContext = { home, legacyHome: options.legacyHome ?? null, log };
  for (const m of pending) {
    log(`v${m.version - 1} → v${m.version}: ${m.name}`);
    try {
      await m.run(ctx);
    } catch (err) {
      // Stop here. The next start tries again (migrations may run twice). The app still opens.
      const error = err instanceof Error ? err.message : String(err);
      log(`failed: ${error}`);
      report.failed = { version: m.version, error };
      break;
    }
    // A migration may have moved the whole folder in (v1), so we read the file again before each write.
    const now = await readVersion(home);
    now.format = m.version;
    now.app = appVersion;
    now.migrations.push({ version: m.version, name: m.name, at: new Date().toISOString() });
    await writeJson(versionFile(home), now);
    report.to = m.version;
    report.ran.push(m.name);
  }

  if (!report.failed && pending.length === 0 && version.app !== appVersion) {
    await writeJson(versionFile(home), { ...version, app: appVersion }); // remember which app used the folder last
  }
  return report;
}

// Copies the data folder to backups/<time>-v<format>/ (without older backups and the copied skills).
// Returns the backup folder, or null when there is nothing to back up yet.
async function backup(home: string, format: number, keep: number): Promise<string | null> {
  let names: string[];
  try { names = await fs.readdir(home); } catch { return null; }
  const skip = new Set(["backups", "claude-plugin"]);
  const items = names.filter((n) => !skip.has(n) && !n.endsWith(".tmp"));
  if (items.length === 0) return null;
  const folder = path.join(home, "backups", new Date().toISOString().replace(/[:.]/g, "-") + "-v" + format);
  await fs.mkdir(folder, { recursive: true });
  for (const name of items) await fs.cp(path.join(home, name), path.join(folder, name), { recursive: true });
  // Keep only the newest backups, so the folder does not grow forever.
  const all = (await fs.readdir(path.join(home, "backups"))).sort();
  for (const old of all.slice(0, Math.max(0, all.length - keep))) {
    await fs.rm(path.join(home, "backups", old), { recursive: true, force: true });
  }
  return folder;
}
