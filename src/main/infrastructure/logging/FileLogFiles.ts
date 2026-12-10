import fs from 'node:fs/promises';

import type { ILogFiles } from '../../application/abstractions/ILogFiles.ts';
import { logExcerpt } from './logExcerpt.ts';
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
    await fs.writeFile(file, await this.#allText());
  }

  async excerpt(now: Date): Promise<string> {
    return logExcerpt((await this.#allText()).split('\n'), now);
  }

  async #allText(): Promise<string> {
    const parts = await Promise.all(logFilesOldestFirst(this.#folder).map((part) => fs.readFile(part, 'utf8')));
    return parts.map((part) => (part && !part.endsWith('\n') ? part + '\n' : part)).join('');
  }
}
