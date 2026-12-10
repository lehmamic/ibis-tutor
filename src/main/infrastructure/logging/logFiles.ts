import fs from 'node:fs';
import path from 'node:path';

export const LOG_FILE = 'main.log';
export const MAX_LOG_BYTES = 1024 * 1024;
export const LOG_FILES_KEPT = 5;

const archived = (folder: string, n: number) => path.join(folder, `main.${n}.log`);

export function logFilesOldestFirst(folder: string): string[] {
  const all = [...Array.from({ length: LOG_FILES_KEPT - 1 }, (_, i) => archived(folder, LOG_FILES_KEPT - 1 - i))];
  return [...all, path.join(folder, LOG_FILE)].filter((file) => fs.existsSync(file));
}

export function archiveLog(file: string, kept = LOG_FILES_KEPT): void {
  const folder = path.dirname(file);
  fs.rmSync(archived(folder, kept - 1), { force: true });
  for (let n = kept - 2; n >= 1; n--)
    if (fs.existsSync(archived(folder, n))) fs.renameSync(archived(folder, n), archived(folder, n + 1));
  fs.renameSync(file, archived(folder, 1));
}
