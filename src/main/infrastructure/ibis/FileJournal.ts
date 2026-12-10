// FileJournal.ts – Ibis' memory between conversations: one note per conversation in journal.jsonl, written by Ibis.
// Ibis (Claude) starts a fresh, short conversation for each activity; the journal is how it does not forget.
import path from 'node:path';

import type { JournalEntry } from '../../application/abstractions/IJournal.ts';
import { appendLine, readLines } from '../persistence/jsonLines.ts';
import { kidFolder } from '../persistence/storage.ts';

export async function appendJournal(kidId: string, entry: Omit<JournalEntry, 'at'>): Promise<void> {
  await appendLine(path.join(kidFolder(kidId), 'journal.jsonl'), {
    at: new Date().toISOString(),
    kind: entry.kind,
    text: String(entry.text).slice(0, 500),
  });
}

export async function readJournal(kidId: string, last = 10): Promise<JournalEntry[]> {
  return (await readLines<JournalEntry>(path.join(kidFolder(kidId), 'journal.jsonl'))).slice(-last);
}
