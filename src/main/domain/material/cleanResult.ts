import type { Task } from '../content/types.ts';
import { cleanTask } from '../content/variant.ts';
import type { MaterialFileNote, MaterialResult } from './types.ts';

export const MAX_MATERIAL_PAGES = 40;

// Why: the limits grow with the pages Claude read, because each page of a material may bring its own words and tasks.
export function cleanResult(d: Record<string, unknown>, pages = 1, files: string[] = []): MaterialResult {
  const pageCount = Math.min(MAX_MATERIAL_PAGES, Math.max(1, Math.floor(pages)));
  const str = (s: unknown, n: number) => String(s || '').slice(0, n);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untrusted items from Claude; every field is checked below
  const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  const fileOf = (item: unknown) => knownFile(item, files);
  const notes = cleanFileNotes(list(d.files), files);
  return {
    summary: str(d.summary, 400),
    kind: d.kind === 'worksheet' ? 'worksheet' : d.kind === 'exercises' ? 'exercises' : 'textbook',
    tasks: list(d.tasks)
      .slice(0, 60 * pageCount)
      .map((t) => withFile(cleanTask(t), fileOf(t)))
      .filter((t): t is Omit<Task, 'id' | 'subject'> => t !== null),
    words: list(d.words)
      .slice(0, 200 * pageCount)
      .map((w) => {
        const file = fileOf(w);
        return { question: str(w.question, 120), answer: str(w.answer, 120), ...(file ? { file } : {}) };
      })
      .filter((w) => w.question && w.answer),
    stumblingBlocks: list(d.stumblingBlocks)
      .slice(0, 10)
      .map((s) => str(s, 160)),
    goals: list(d.goals)
      .slice(0, 10)
      .map((s) => str(s, 160)),
    ...(notes.length ? { files: notes } : {}),
  };
}

const PROBLEM_CHARS = 160;

function knownFile(item: unknown, files: string[]): string | undefined {
  const file = item && typeof item === 'object' ? (item as { file?: unknown }).file : undefined;
  return typeof file === 'string' && files.includes(file) ? file : undefined;
}

function withFile<T extends object>(item: T | null, file: string | undefined): T | null {
  return item && file ? { ...item, file } : item;
}

function cleanFileNotes(notes: unknown[], files: string[]): MaterialFileNote[] {
  const seen = new Set<string>();
  const clean: MaterialFileNote[] = [];
  for (const note of notes) {
    const file = knownFile(note, files);
    if (!file || seen.has(file)) continue;
    seen.add(file);
    const problem = String((note as { problem?: unknown }).problem ?? '')
      .trim()
      .slice(0, PROBLEM_CHARS);
    clean.push({ file, ...(problem ? { problem } : {}) });
  }
  return clean;
}
