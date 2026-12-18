import type { FormKind } from './types.ts';

type FormRule = {
  normalise: (s: string, sentenceStarts: readonly number[], equalLetters: readonly string[][]) => string;
  formTag: string;
  strictTag: string;
  notePart: string;
  strictHint: string;
};

const MARK = String.raw`[!?;:…]|(?<!\d)[.,]|[.,](?!\d)`;
const PUNCTUATION_MARK = new RegExp(MARK, 'g');
const MARK_BEFORE_WORD = new RegExp(`(${MARK})(?=[\\p{L}\\d])`, 'gu');
const SENTENCE_END = /[.!?…]/;
const ENDS_SENTENCE = /[.!?…][^\p{L}\d]*$/u;
const WORD = /[^\s']*\p{L}[^\s']*/gu;
const CAPITAL = /\p{Lu}/u;
const STARTS_WITH_CAPITAL = /^[^\p{L}]*\p{Lu}/u;

const wordsOf = (s: string): RegExpExecArray[] => [...s.matchAll(WORD)];

export function sentenceStarts(solution: string): number[] {
  const words = wordsOf(solution);
  const isSentence = solution.trim().split(/\s+/).length > 1 || SENTENCE_END.test(solution.trim().slice(-1));
  const startsSentence = (word: RegExpExecArray, i: number): boolean =>
    i === 0 ? isSentence : ENDS_SENTENCE.test(solution.slice(words[i - 1].index, word.index));
  return words.flatMap((word, i) => (startsSentence(word, i) && STARTS_WITH_CAPITAL.test(word[0]) ? [i] : []));
}

function lowerSentenceStarts(s: string, starts: readonly number[]): string {
  let index = 0;
  return s.replace(WORD, (word) => (starts.includes(index++) ? word.replace(CAPITAL, (c) => c.toLowerCase()) : word));
}

// Why only these scripts: й and и are two letters, not one letter with and without an accent.
const ACCENTED = /([\p{Script=Latin}\p{Script=Greek}])\p{M}+/gu;
const STRESS_MARK = /[\u0300\u0301]/g;

export const withoutAccentMarks = (s: string): string =>
  s.normalize('NFD').replace(ACCENTED, '$1').replace(STRESS_MARK, '').normalize('NFC');

function sameLetters(s: string, groups: readonly string[][]): string {
  let out = s;
  for (const [first, ...others] of groups)
    for (const other of others) out = out.replaceAll(other, first).replaceAll(other.toUpperCase(), first.toUpperCase());
  return out;
}

export const FORM_RULES: Record<FormKind, FormRule> = {
  ligature: {
    normalise: (s) => s.replace(/oe/g, 'œ').replace(/O[eE]/g, 'Œ'),
    formTag: 'Form: œ',
    strictTag: 'œ',
    notePart: 'das œ (o und e zusammen)',
    strictHint: 'Fast! Hier schreibt man œ (o und e zusammen).',
  },
  spacing: {
    normalise: (s) =>
      s
        .replace(/\s*'\s*/g, "'")
        .replace(/\s+(?=[.!?,;:…])/g, '')
        .replace(MARK_BEFORE_WORD, '$1 ')
        .replace(/\s+/g, ' ')
        .trim(),
    formTag: 'Form: Leerschlag',
    strictTag: 'Leerschlag',
    notePart: 'die Leerschläge',
    strictHint: 'Fast! Achte auf die Leerschläge.',
  },
  punctuation: {
    normalise: (s) => s.replace(PUNCTUATION_MARK, ''),
    formTag: 'Form: Satzzeichen',
    strictTag: 'Satzzeichen',
    notePart: 'die Satzzeichen',
    strictHint: 'Fast! Achte auf die Satzzeichen.',
  },
  capital: {
    normalise: lowerSentenceStarts,
    formTag: 'Form: Grossbuchstabe',
    strictTag: 'Grossbuchstabe',
    notePart: 'den Grossbuchstaben am Satzanfang',
    strictHint: 'Fast! Am Satzanfang schreibt man gross.',
  },
  accent: {
    normalise: withoutAccentMarks,
    formTag: 'Form: Akzent',
    strictTag: 'Akzentzeichen',
    notePart: 'die Akzente',
    strictHint: 'Fast! Achte auf die Akzente.',
  },
  letters: {
    normalise: (s, _starts, equalLetters) => sameLetters(s, equalLetters),
    formTag: 'Form: Buchstabe',
    strictTag: 'Ähnlicher Buchstabe',
    notePart: 'die Buchstaben, die sich ähnlich sind',
    strictHint: 'Fast! Achte auf die Buchstaben, die sich ähnlich sind.',
  },
};

export const FORM_KINDS = Object.keys(FORM_RULES) as FormKind[];

// Why not all: a missing accent is a mistake unless the profile of the language says otherwise.
export const DEFAULT_FORM_KINDS: readonly FormKind[] = ['ligature', 'spacing', 'punctuation', 'capital'];

export const isFormKind = (x: unknown): x is FormKind => typeof x === 'string' && x in FORM_RULES;

export const normalise = (
  s: string,
  kinds: readonly FormKind[],
  starts: readonly number[] = [],
  equalLetters: readonly string[][] = [],
): string =>
  FORM_KINDS.filter((k) => kinds.includes(k)).reduce((out, k) => FORM_RULES[k].normalise(out, starts, equalLetters), s);

export function formNote(kinds: readonly FormKind[]): string {
  const parts = kinds.map((k) => FORM_RULES[k].notePart);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} und ${parts.at(-1)}` : parts[0];
  return `Achte noch auf ${list}.`;
}

export function caseSlips(
  answer: string,
  solution: string,
  starts: readonly number[],
): { atSentenceStartOnly: boolean; missingCapital: boolean } {
  const given = wordsOf(answer).map((m) => m[0]),
    expected = wordsOf(solution).map((m) => m[0]);
  const slips = expected.flatMap((word, i) => (given[i] !== undefined && given[i] !== word ? [i] : []));
  const missingCapital = slips.some((i) =>
    [...expected[i]].some((c, j) => CAPITAL.test(c) && given[i][j] === c.toLowerCase()),
  );
  return { atSentenceStartOnly: slips.length > 0 && slips.every((i) => starts.includes(i)), missingCapital };
}

const FORM_TAGS: ReadonlySet<string> = new Set(
  FORM_KINDS.flatMap((k) => [FORM_RULES[k].formTag, FORM_RULES[k].strictTag]),
);

export const isFormTag = (tag: string): boolean => FORM_TAGS.has(tag);
