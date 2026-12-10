// IJournal.ts – Ibis' memory between conversations: its notes (journal.jsonl).

// ---------- Ibis' memory between conversations ----------
export type JournalEntry = { at: string; kind: 'talk' | 'practice' | 'worksheet' | 'app'; text: string };
