import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type MigrationLock = Record<string, string>;
export type FormatLock = { version: number; files: Record<string, string> };

const MIGRATION_FILE = /^\d{3}-[\w-]+\.ts$/;
const DATA_FOLDER = 'AGENTS.md "Data folder"';

export const checksum = (text: string) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');

const fileChecksum = (file: string) => checksum(fs.readFileSync(file, 'utf8'));

export const readLock = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

export function checkMigrationLock(migrationsDir: string, lock: MigrationLock, lockName: string): string[] {
  const files = fs.readdirSync(migrationsDir).filter((f) => MIGRATION_FILE.test(f) && !f.endsWith('.test.ts'));
  const next = files.length + 1;
  const changed = files.flatMap((file) => {
    const sum = fileChecksum(path.join(migrationsDir, file));
    if (!(file in lock))
      return [
        `${file}: a new migration has no checksum in ${lockName}. Shipped migrations never change (${DATA_FOLDER}). Instead: once it is final, add "${file}": "${sum}" to ${lockName}.`,
      ];
    if (lock[file] !== sum)
      return [
        `${file}: a shipped migration changed. Shipped migrations never change (${DATA_FOLDER}), because folders that already ran it would never get the change. Instead: revert it and write migration v${next} with the change.`,
      ];
    return [];
  });
  const gone = Object.keys(lock)
    .filter((file) => !files.includes(file))
    .map(
      (file) =>
        `${file}: is in ${lockName} but gone. Shipped migrations never change or go away (${DATA_FOLDER}). Instead: restore it.`,
    );
  return [...changed, ...gone];
}

const VERSION_TEST = /\btest\(\s*['"`]v(\d+):/g;

export function checkMigrationTests(count: number, testSource: string): string[] {
  const tested = new Set([...testSource.matchAll(VERSION_TEST)].map((m) => Number(m[1])));
  return Array.from({ length: count }, (_, i) => i + 1)
    .filter((version) => !tested.has(version))
    .map(
      (version) =>
        `migration v${version} has no test. Every migration has a test with a folder in the old format (${DATA_FOLDER}). Instead: add test('v${version}: …') to test/migrations.test.ts.`,
    );
}

export function checkFormatLock(root: string, lock: FormatLock, migrations: number, lockName: string): string[] {
  const problems: string[] = [];
  if (lock.version !== migrations)
    problems.push(
      `${lockName}: version is ${lock.version}, but there are ${migrations} migrations. A new migration means a file format changed (${DATA_FOLDER}). Instead: check that the stored shapes in the files of ${lockName} match migration v${migrations}, then set version to ${migrations}.`,
    );
  for (const [file, sum] of Object.entries(lock.files)) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) {
      problems.push(`${file}: is in ${lockName} but gone. Instead: remove it from ${lockName}, or restore it.`);
      continue;
    }
    const now = fileChecksum(full);
    if (now !== sum)
      problems.push(
        `${file}: the stored shapes changed. A file format changes only with a migration (${DATA_FOLDER}); new fields stay optional, and old files must still read. Instead: if a stored shape changed, add migration v${migrations + 1} and set version in ${lockName} to it; then put "${file}": "${now}" into ${lockName}.`,
      );
  }
  return problems;
}

export function formatFiles(root: string, domainDir = 'src/main/domain'): string[] {
  const base = path.join(root, domainDir);
  return fs
    .readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(base, e.name, 'types.ts')))
    .map((e) => path.posix.join(domainDir, e.name, 'types.ts'))
    .sort();
}
