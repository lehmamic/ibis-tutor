import { checkNumber, simplify } from '../practice/checkAnswer.ts';
import type { CheckWay, Reading, Task, TaskCheck, TaskKind } from './types.ts';

export type SubjectRef = { id?: string; name?: string };

export const CHECK_WAYS = ['substitute', 'reverse', 'secondWay'] as const satisfies readonly CheckWay[];
const READINGS: readonly Reading[] = ['clear', 'inferred', 'unsure'];

const MATH_ID = 'ma';
const GYMI_ID = 'gy';
const MATH_NAME = /^(math|rechnen|kopfrechnen|geometrie|algebra)/i;
const GYMI_NAME = /gymi/i;
const GYMI_MATH_KINDS: readonly TaskKind[] = ['number', 'representation'];

const RESULT_CHARS = 120;
const NOTE_CHARS = 160;

export const isMathSubject = ({ id, name }: SubjectRef): boolean =>
  id === MATH_ID || MATH_NAME.test(name?.trim() ?? '');

const isGymiSubject = ({ id, name }: SubjectRef): boolean => id === GYMI_ID || GYMI_NAME.test(name ?? '');

const isKnownSubject = ({ id, name }: SubjectRef): boolean => !!id || !!name?.trim();

export const mayHoldMath = (subject: SubjectRef): boolean =>
  isMathSubject(subject) || isGymiSubject(subject) || !isKnownSubject(subject);

// Why the kind for the Gymi: its subject mixes maths and German, and only these kinds are surely maths.
export const needsCheck = (subject: SubjectRef, kind: TaskKind): boolean =>
  isMathSubject(subject) || (isGymiSubject(subject) && GYMI_MATH_KINDS.includes(kind));

export function checkProblem(task: Pick<Task, 'kind' | 'solutions' | 'check'>): 'missing' | 'mismatch' | null {
  const { kind, check } = task;
  if (!check) return 'missing';
  // Why: a damaged job file may hold a task without solutions.
  const solutions = Array.isArray(task.solutions) ? task.solutions : [];
  if (kind === 'number') return checkNumber(check.result, solutions[0]).ok ? null : 'mismatch';
  if (kind === 'choice') return simplify(check.result) === simplify(solutions[0]) ? null : 'mismatch';
  return null;
}

export function cleanCheck(raw: unknown): TaskCheck | undefined {
  const { way, result, script } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const known = CHECK_WAYS.find((w) => w === way);
  const text = typeof result === 'string' || typeof result === 'number' ? String(result).trim() : '';
  if (!known || !text) return undefined;
  return { way: known, result: text.slice(0, RESULT_CHARS), ...(script === true ? { script } : {}) };
}

export function cleanReading(raw: { reading?: unknown; readingNote?: unknown }): Pick<Task, 'reading' | 'readingNote'> {
  const reading = READINGS.find((r) => r === raw.reading);
  if (!reading) return {};
  const note = typeof raw.readingNote === 'string' ? raw.readingNote.trim().slice(0, NOTE_CHARS) : '';
  return { reading, ...(note ? { readingNote: note } : {}) };
}
