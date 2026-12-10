export type JournalEntry = { at: string; kind: 'talk' | 'practice' | 'worksheet' | 'app'; text: string };

export interface IJournal {
  read(kidId: string, last: number): Promise<JournalEntry[]>;
  append(kidId: string, entry: Omit<JournalEntry, 'at'>): Promise<void>;
}
