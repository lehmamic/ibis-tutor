export type JournalEntry = { at: string; kind: 'talk' | 'practice' | 'worksheet' | 'app'; text: string };

export const JOURNAL_TEXT_CHARS = 500;

export interface IJournal {
  read(kidId: string, last: number): Promise<JournalEntry[]>;
  append(kidId: string, entry: Omit<JournalEntry, 'at'>): Promise<void>;
}
