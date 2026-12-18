import { checkProblem, mayHoldMath, needsCheck, type SubjectRef } from '../content/mathContent.ts';
import type { Task } from '../content/types.ts';
import { cleanTask } from '../content/variant.ts';
import { cleanLanguageProfiles } from '../languages/cleanLanguageProfile.ts';
import { languageTag } from '../languages/languageTag.ts';
import { resultLanguages } from '../languages/resultLanguages.ts';
import type { LanguageTag } from '../languages/types.ts';
import { cleanDiagnosis } from '../practice/mathLabels.ts';
import { listeningTasks } from './listeningTasks.ts';
import { MAX_RESULT_BLOCKS } from './resultBlocks.ts';
import type { MaterialFileNote, MaterialResult, SheetMistake } from './types.ts';

type NewTask = Omit<Task, 'id' | 'subject'>;

export const MAX_MATERIAL_PAGES = 40;

// Why: the limits grow with the pages Claude read, because each page of a material may bring its own words and tasks.
export function cleanResult(
  d: Record<string, unknown>,
  pages = 1,
  files: string[] = [],
  subject: SubjectRef = {},
): MaterialResult {
  const pageCount = Math.min(MAX_MATERIAL_PAGES, Math.max(1, Math.floor(pages)));
  const str = (s: unknown, n: number) => String(s || '').slice(0, n);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untrusted items from Claude; every field is checked below
  const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  const fileOf = (item: unknown) => knownFile(item, files);
  const notes = cleanFileNotes(list(d.files), files);
  const tasks = list(d.tasks)
    .slice(0, 60 * pageCount)
    .map((t) => withFile(cleanTask(t), fileOf(t)))
    .filter((t): t is NewTask => t !== null)
    .concat(listeningTasks(list(d.listening), pageCount, fileOf));
  const accepted = tasks.filter((t) => !needsCheck(subject, t.kind) || !checkProblem(t));
  const refused = tasks.length - accepted.length;
  const kind = d.kind === 'worksheet' ? 'worksheet' : d.kind === 'exercises' ? 'exercises' : 'textbook';
  const mistakes = kind === 'worksheet' && mayHoldMath(subject) ? cleanMistakes(list(d.mistakes), files) : [];
  const words = list(d.words)
    .slice(0, 200 * pageCount)
    .map((w) => {
      const file = fileOf(w);
      return {
        question: str(w.question, 120),
        answer: str(w.answer, 120),
        ...tagOf('questionLang', w.questionLang),
        ...tagOf('answerLang', w.answerLang),
        ...(file ? { file } : {}),
      };
    })
    .filter((w) => w.question && w.answer);
  const languages = resultLanguages({ words, tasks: accepted }, cleanLanguageProfiles(d.languages));
  return {
    summary: str(d.summary, 400),
    kind,
    tasks: accepted.map((t) => withReading(t, files.length > 0, needsCheck(subject, t.kind))),
    words,
    stumblingBlocks: list(d.stumblingBlocks)
      .slice(0, MAX_RESULT_BLOCKS)
      .map((s) => str(s, 160)),
    goals: list(d.goals)
      .slice(0, 10)
      .map((s) => str(s, 160)),
    ...(notes.length ? { files: notes } : {}),
    ...(refused ? { refused } : {}),
    ...(mistakes.length ? { mistakes } : {}),
    ...(languages.length ? { languages } : {}),
  };
}

const tagOf = <K extends string>(key: K, raw: unknown): Partial<Record<K, LanguageTag>> => {
  const tag = languageTag(raw);
  return tag ? ({ [key]: tag } as Record<K, LanguageTag>) : {};
};

const PROBLEM_CHARS = 160;
const MISTAKES = 30;
const MISTAKE_CHARS = { question: 300, given: 120 } as const;

export function knownFile(item: unknown, files: string[]): string | undefined {
  const file = item && typeof item === 'object' ? (item as { file?: unknown }).file : undefined;
  return typeof file === 'string' && files.includes(file) ? file : undefined;
}

function withFile<T extends object>(item: T | null, file: string | undefined): T | null {
  return item && file ? { ...item, file } : item;
}

// Why unsure by default: what nobody vouched for on a photo, the parents look at first.
function withReading(task: NewTask, fromFile: boolean, math: boolean): NewTask {
  if (fromFile) return math && !task.reading ? { ...task, reading: 'unsure' } : task;
  const { reading: _reading, readingNote: _note, ...typed } = task;
  return typed;
}

export function cleanFileNotes(notes: unknown[], files: string[]): MaterialFileNote[] {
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

function cleanMistakes(raw: unknown[], files: string[]): SheetMistake[] {
  return raw
    .flatMap((x): SheetMistake[] => {
      const diagnosis = cleanDiagnosis(x);
      if (!diagnosis) return [];
      const { question, given } = x as Record<string, unknown>;
      const text = (value: unknown, n: number) =>
        String(value ?? '')
          .trim()
          .slice(0, n);
      const file = knownFile(x, files);
      const asked = text(question, MISTAKE_CHARS.question);
      if (!asked) return [];
      return [{ ...diagnosis, question: asked, given: text(given, MISTAKE_CHARS.given), ...(file ? { file } : {}) }];
    })
    .slice(0, MISTAKES);
}
