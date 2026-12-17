import path from 'node:path';

import { type IJournal, JOURNAL_TEXT_CHARS, type JournalEntry } from '../../application/abstractions/IJournal.ts';
import { appendLine, readLines } from '../persistence/jsonLines.ts';
import { kidFolder } from '../persistence/storage.ts';

export async function appendJournal(kidId: string, entry: Omit<JournalEntry, 'at'>): Promise<void> {
  await appendLine(path.join(kidFolder(kidId), 'journal.jsonl'), {
    at: new Date().toISOString(),
    kind: entry.kind,
    text: String(entry.text).slice(0, JOURNAL_TEXT_CHARS),
  });
}

export async function readJournal(kidId: string, last = 10): Promise<JournalEntry[]> {
  return (await readLines<JournalEntry>(path.join(kidFolder(kidId), 'journal.jsonl'))).slice(-last);
}

export class FileJournal implements IJournal {
  read(kidId: string, last: number): Promise<JournalEntry[]> {
    return readJournal(kidId, last);
  }

  append(kidId: string, entry: Omit<JournalEntry, 'at'>): Promise<void> {
    return appendJournal(kidId, entry);
  }
}
