import fs from 'node:fs/promises';

import type { ILogFiles } from '../../application/abstractions/ILogFiles.ts';
import { logFilesOldestFirst } from './logFiles.ts';

export class FileLogFiles implements ILogFiles {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  folder(): string {
    return this.#folder;
  }

  async exportTo(file: string): Promise<void> {
    const parts = await Promise.all(logFilesOldestFirst(this.#folder).map((part) => fs.readFile(part, 'utf8')));
    const text = parts.map((part) => (part && !part.endsWith('\n') ? part + '\n' : part)).join('');
    await fs.writeFile(file, text);
  }
}
