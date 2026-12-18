import { cleanReading } from '../content/mathContent.ts';
import { KidError } from '../KidError.ts';
import { cleanFileNotes, knownFile } from './cleanResult.ts';
import type { HomeworkReading, HomeworkTask } from './types.ts';

export const NO_HOMEWORK =
  'Ibis hat auf dem Foto keine Mathe-Aufgabe gefunden. Mach ein neues Foto von deiner Mathe-Hausaufgabe.';

export const HOMEWORK_LIMITS = { tasks: 60, n: 12, question: 600, work: 400, title: 80 } as const;

const PRIVATE_LINE =
  /(^|[\n;|,])[^\S\n]*(?:name|vorname|nachname|klasse|schule|schulhaus|lehrer(?:in)?|lehrperson|adresse)[^\S\n]*:[^\n;|,]*/gi;
const PLACEHOLDER = /(?:^|[\s=+\-−–·×*:÷/(])\?|_|□|…|\.{3}|(?<![\p{L}])x(?![\p{L}])/iu;

const SIGN = '[-−]?';
const NUMBER = String.raw`(?:(?:CHF|Fr\.|€)\s*)?\d[\d'’]*(?:[.,]\d+)*[²³]?`;
const UNIT = String.raw`(?:\s*(?:Fr\.|(?!(?:und|oder)(?!\p{L}))\p{L}+(?:/\p{L}+)?[²³]?|[°%€]))?`;
const QUANTITY = NUMBER + UNIT;
const OPERATOR = String.raw`(?:[-+−–·×*:÷/x]|plus|minus|mal|durch)`;
const CALCULATION = String.raw`${QUANTITY}[\s)]*${OPERATOR}[\s(]*${SIGN}${QUANTITY}[\s)]*`;
const THOUSANDS = String.raw`(?: \d{3}(?!\d)(?!\s*${OPERATOR}\s*\d))*`;
const FRACTION = String.raw`(?:\d+ )?\d+/\d+`;
const REMAINDER = String.raw`,?\s*(?:Rest|R)\.?\s*\d+`;
const SMALLER_UNITS = String.raw`(?:\s+\d+\s*(?:kg|g|km|m|dm|cm|mm|h|min|s|hl|l|dl|cl|ml|Rp\.?)(?!\p{L})(?!\s*${OPERATOR}\s*\d))*`;
const RESULT = String.raw`${SIGN}(?:${FRACTION}|${NUMBER}${THOUSANDS})(?:${REMAINDER}|${UNIT}${SMALLER_UNITS})`;

const TIMES_X = new RegExp(String.raw`(\d${UNIT}\s*)x(?=\s*\d)`, 'giu');
const UNKNOWN =
  /(?<![\p{L}\d]\s*|\p{L}\/)[a-z]\s*[-+−–·×*:÷/]|(?:[-+−–·×*:÷]|(?<!\p{L})\/)\s*[a-z](?!\p{L})|\d\s*(?![mglhst])[a-z](?!\p{L})/u;
const CALCULATED = new RegExp(
  String.raw`(${CALCULATION}=)(?!\s*\(?${SIGN}${CALCULATION})\s*${RESULT}(?:\s*=\s*${RESULT})*(?:\s*\.(?=\s*$))?`,
  'giu',
);
const EXPRESSIONS = /(;|\n|,\s+(?!R(?:est)?(?!\p{L}))|(?<=[^\s(+·×*:÷/=−–-]\s+)(?=[a-z]\)\s))/u;

const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const text = (x: unknown, max: number): string =>
  typeof x === 'string' || typeof x === 'number' ? String(x).trim().slice(0, max).trim() : '';

const withoutPrivate = (x: string): string =>
  x
    .replace(PRIVATE_LINE, '$1')
    .replace(/^[\s;|,]+/, '')
    .trim();

const asksForPart = (expression: string): boolean => {
  const text = expression.replace(TIMES_X, '$1·');
  return PLACEHOLDER.test(text) || UNKNOWN.test(text);
};

// Why only after a calculation: its result is the solution, but «Länge = 12 cm» is given.
const withoutResults = (text: string): string =>
  text
    .split(EXPRESSIONS)
    .map((part) => (asksForPart(part) ? part : part.replace(CALCULATED, '$1')))
    .join('');

export const homeworkTitle = (x: unknown): string => withoutPrivate(text(x, HOMEWORK_LIMITS.title));

const questionOf = (x: unknown): string => withoutResults(withoutPrivate(text(x, HOMEWORK_LIMITS.question))).trim();

function cleanHomeworkTask(x: unknown, index: number, files: string[]): HomeworkTask[] {
  if (!x || typeof x !== 'object') return [];
  const raw = x as Record<string, unknown>;
  const question = questionOf(raw.question);
  if (!question) return [];
  const { reading = 'unsure', readingNote } = cleanReading(raw);
  const note = readingNote && withoutResults(withoutPrivate(readingNote));
  const work = withoutPrivate(text(raw.work, HOMEWORK_LIMITS.work));
  const file = knownFile(raw, files);
  return [
    {
      n: text(raw.n, HOMEWORK_LIMITS.n) || String(index + 1),
      question,
      reading,
      ...(note ? { readingNote: note } : {}),
      ...(work ? { work } : {}),
      ...(file ? { file } : {}),
    },
  ];
}

// Why a whitelist: whatever else the agent answers (solutions, check, explain, correction) must never be stored.
export function cleanHomework(answer: Record<string, unknown>, files: string[] = []): HomeworkReading {
  const tasks = list(answer.tasks)
    .slice(0, HOMEWORK_LIMITS.tasks)
    .flatMap((t, i) => cleanHomeworkTask(t, i, files));
  if (!tasks.length) throw new KidError(NO_HOMEWORK);
  const notes = cleanFileNotes(list(answer.files), files);
  return { tasks, ...(notes.length ? { files: notes } : {}) };
}
