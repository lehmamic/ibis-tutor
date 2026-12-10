// jsonLines.ts – ".jsonl" files: one JSON object per line, so adding a line never breaks the lines before.
import fs from 'node:fs/promises';

import { appendDurable } from './storage.ts';

export async function readLines<T>(file: string): Promise<T[]> {
  let text: string;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    return [];
  }
  return parseLines<T>(text);
}

export function parseLines<T>(text: string): T[] {
  const out: T[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* a broken line is skipped, never a crash */
    }
  }
  return out;
}

export async function appendLine(file: string, value: unknown): Promise<void> {
  await appendDurable(file, JSON.stringify(value) + '\n');
}
