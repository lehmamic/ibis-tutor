import { checkNumber, type CheckRules, checkWord } from '../practice/checkAnswer.ts';
import type { CheckResult } from '../practice/types.ts';
import { formatNumber } from './expression.ts';
import { coords } from './geometry.ts';
import type { Expected, Field, FieldAnswer, FigureAnswers, Scene, XY } from './types.ts';

export const ANSWER_ALL = 'Beantworte alle Felder in der Darstellung.';
const FRACTION_HINT = 'Schreib einen Bruch, zum Beispiel 3/4.';
const EPSILON = 1e-6;

const ownEntries = (parsed: object): FigureAnswers => Object.assign(Object.create(null) as FigureAnswers, parsed);

export function readFigureAnswers(given: string): FigureAnswers | null {
  try {
    const parsed: unknown = JSON.parse(given);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? ownEntries(parsed) : null;
  } catch {
    // Why silent: an answer that is not JSON is simply not a complete figure answer.
    return null;
  }
}

const isBlank = (f: Field, v: FieldAnswer | undefined) =>
  v === undefined ||
  v === null ||
  (typeof v === 'string' && !v.trim()) ||
  (Array.isArray(v) && v.length < (f.shape.kind === 'segment' ? 2 : 1));

function answerPart(f: Field, v: FieldAnswer): string {
  if (typeof v === 'number') return formatNumber(v);
  if (typeof v === 'string') return v.trim();
  if (f.shape.kind === 'regions') return `${v.length} gefärbt`;
  const points = v.filter((p): p is XY => Array.isArray(p));
  if (points.length) return points.map(coords).join(' – ');
  return v.length === 2 ? coords(v as unknown as XY) : '';
}

export function figureAnswerText(scene: Scene, given: string): string {
  const answers = readFigureAnswers(given) ?? ownEntries({});
  return scene.fields
    .filter((f) => !isBlank(f, answers[f.id]))
    .map((f) => `${f.label} = ${answerPart(f, answers[f.id] as FieldAnswer)}`)
    .join(' · ');
}

export const isRequired = (f: Field) => f.expected.kind !== 'regions-count' && f.expected.kind !== 'regions-ids';

export function missingFields(scene: Scene, given: string): string[] {
  const answers = readFigureAnswers(given) ?? ownEntries({});
  return scene.fields.filter((f) => isRequired(f) && isBlank(f, answers[f.id])).map((f) => f.label);
}

export function checkFigure(scene: Scene, given: string, rules: CheckRules = {}): CheckResult {
  const answers = readFigureAnswers(given);
  if (!answers) return { ok: false, hint: ANSWER_ALL };
  const results = scene.fields.map((f) => ({ field: f, result: checkField(f, answers[f.id], rules) }));
  const wrong = results.filter((r) => !r.result.ok);
  if (!wrong.length) {
    const noted = results.find((r) => r.result.note);
    return { ok: true, ...(noted ? { tag: noted.result.tag, note: noted.result.note, diff: noted.result.diff } : {}) };
  }
  const first = wrong[0].result;
  const where = `Schau nochmal bei ${wrong.map((r) => r.field.label).join(', ')}.`;
  return {
    ok: false,
    ...(first.tag ? { tag: first.tag } : {}),
    hint: first.hint ? `${where} ${first.hint}` : where,
    fields: wrong.map((r) => r.field.id),
  };
}

function checkField(field: Field, v: FieldAnswer | undefined, rules: CheckRules): CheckResult {
  const e: Expected = field.expected;
  switch (e.kind) {
    case 'number':
      return checkNumber(typeof v === 'number' ? String(v) : String(v ?? ''), String(e.value));
    case 'fraction': {
      const value = fractionValue(v);
      if (value === null) return { ok: false, hint: FRACTION_HINT };
      return { ok: Math.abs(value - e.value) < EPSILON };
    }
    case 'word':
      return checkWord(String(v ?? ''), [...e.values], rules);
    case 'point-line':
      return { ok: typeof v === 'number' && Math.abs(v - e.value) < EPSILON };
    case 'point-grid':
      return { ok: samePoint(asPoint(v), e.value) };
    case 'pointer': {
      if (typeof v !== 'number') return { ok: false };
      const diff = Math.abs(((((v - e.value) % 360) + 540) % 360) - 180);
      return { ok: diff <= e.tolerance + EPSILON };
    }
    case 'regions-ids': {
      const chosen = asIds(v);
      return { ok: chosen.length === e.ids.length && chosen.every((id, i) => id === e.ids[i]) };
    }
    case 'regions-count':
      return { ok: asIds(v).length === e.count };
    case 'segment-ends': {
      const [a, b] = asSegment(v);
      return { ok: (samePoint(a, e.from) && samePoint(b, e.to)) || (samePoint(a, e.to) && samePoint(b, e.from)) };
    }
    case 'segment-length': {
      const [a, b] = asSegment(v);
      return { ok: !!a && !!b && Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - e.length) < EPSILON };
    }
  }
}

function fractionValue(v: FieldAnswer | undefined): number | null {
  if (typeof v === 'number') return v;
  const s = String(v ?? '')
    .trim()
    .replace(',', '.');
  const parts = /^(-?\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?$/.exec(s);
  if (!parts) return null;
  const den = parts[2] === undefined ? 1 : Number(parts[2]);
  return den ? Number(parts[1]) / den : null;
}

const asPoint = (v: unknown): XY | null =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number') ? [v[0] as number, v[1] as number] : null;

const samePoint = (a: XY | null, b: XY): boolean =>
  !!a && Math.abs(a[0] - b[0]) < EPSILON && Math.abs(a[1] - b[1]) < EPSILON;

const asIds = (v: unknown): number[] =>
  Array.isArray(v) ? [...new Set(v.filter((n): n is number => typeof n === 'number'))].sort((a, b) => a - b) : [];

const asSegment = (v: unknown): [XY | null, XY | null] =>
  Array.isArray(v) && v.length === 2 ? [asPoint(v[0]), asPoint(v[1])] : [null, null];
