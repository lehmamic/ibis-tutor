import fs from 'node:fs/promises';

import type { ILogFiles, StoredLogEntry } from '../../application/abstractions/ILogFiles.ts';
import type { LogRecord } from './logEntry.ts';
import { excerptOfKeys, excerptOfRecords } from './logExcerpt.ts';
import { logFilesOldestFirst } from './logFiles.ts';
import { lineHasContent, parsedRecords, withKeys } from './logRecords.ts';

const withoutContent = (text: string): string =>
  text
    .split('\n')
    .filter((line) => !lineHasContent(line))
    .join('\n');

type ParsedFile = { size: number; mtimeMs: number; records: LogRecord[] };

export class FileLogFiles implements ILogFiles {
  readonly #folder: string;
  readonly #parsed = new Map<string, ParsedFile>();

  constructor(folder: string) {
    this.#folder = folder;
  }

  folder(): string {
    return this.#folder;
  }

  async exportTo(file: string): Promise<void> {
    await fs.writeFile(file, withoutContent(await this.#allText()));
  }

  async excerpt(now: Date): Promise<string> {
    return excerptOfRecords(await this.#allRecords(), now);
  }

  async records(): Promise<StoredLogEntry[]> {
    return withKeys(await this.#allRecords());
  }

  async excerptOf(keys: string[], now: Date): Promise<string> {
    return excerptOfKeys(withKeys(await this.#allRecords()), keys, now);
  }

  async #allRecords(): Promise<LogRecord[]> {
    const files = logFilesOldestFirst(this.#folder);
    for (const known of this.#parsed.keys()) if (!files.includes(known)) this.#parsed.delete(known);
    return (await Promise.all(files.map((file) => this.#recordsOf(file)))).flat();
  }

  async #recordsOf(file: string): Promise<LogRecord[]> {
    const stat = await fs.stat(file).catch((e: unknown) => {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    });
    if (!stat) return [];
    const known = this.#parsed.get(file);
    if (known && known.size === stat.size && known.mtimeMs === stat.mtimeMs) return known.records;
    const records = parsedRecords(await fs.readFile(file, 'utf8'));
    this.#parsed.set(file, { size: stat.size, mtimeMs: stat.mtimeMs, records });
    return records;
  }

  async #allText(): Promise<string> {
    const parts = await Promise.all(logFilesOldestFirst(this.#folder).map((part) => fs.readFile(part, 'utf8')));
    return parts.map((part) => (part && !part.endsWith('\n') ? part + '\n' : part)).join('');
  }
}
