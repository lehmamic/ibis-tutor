import { APP_LANGUAGE, sameLanguage } from '../languages/languageTag.ts';
import type { LanguageRules } from '../languages/types.ts';
import {
  caseSlips,
  DEFAULT_FORM_KINDS,
  FORM_KINDS,
  FORM_RULES,
  formNote,
  normalise,
  sentenceStarts,
  withoutAccentMarks,
} from './formKinds.ts';
import { textDiff } from './textDiff.ts';
import type { CheckResult, FormKind, PracticeTask } from './types.ts';

export type { CheckResult };

export const WRITE_SOMETHING = 'Schreib etwas hin, auch wenn du unsicher bist.';

export const GERMAN = 'de';

export type CheckRules = { subject?: string; strict?: readonly FormKind[]; language?: LanguageRules };

export const UNSPECIFIC_TAG = 'Wort';

export function checkAnswer(
  task: Pick<PracticeTask, 'kind' | 'solutions'> & Partial<Pick<PracticeTask, 'subject' | 'strict' | 'rules'>>,
  answer: string,
): CheckResult {
  if (task.kind === 'choice') return { ok: answer === task.solutions[0] };
  return task.kind === 'number'
    ? checkNumber(answer, task.solutions[0])
    : checkWord(answer, task.solutions, { subject: task.subject, strict: task.strict, language: task.rules });
}

const tidy = (s: string): string =>
  String(s || '')
    .normalize('NFC')
    .replace(/[’`´‘]/g, "'")
    .trim();

export const simplify = (s: string): string => normalise(tidy(s).toLowerCase(), ['ligature', 'punctuation', 'spacing']);

const withoutApostrophes = (s: string) => s.replace(/['\s]/g, '');
const apostrophes = (s: string) => s.split("'").length - 1;
const DEFAULT_ARTICLES: readonly (readonly string[])[] = [
  ["l'", 'le', 'la', 'les', 'un', 'une', 'the', 'a', 'an', 'der', 'die', 'das'],
  ['mon', 'ma', 'mes'],
];
function splitArticle(s: string, articles: readonly string[]): [string, string] {
  const elided = articles.find((a) => a.endsWith("'") && s.startsWith(a));
  if (elided) return [elided, s.slice(elided.length)];
  const i = s.indexOf(' '),
    first = i < 0 ? s : s.slice(0, i);
  return articles.includes(first) && i > 0 ? [first, s.slice(i + 1)] : ['', s];
}

export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function formKindsFor({ subject, language }: CheckRules): FormKind[] {
  const known = language?.form ?? DEFAULT_FORM_KINDS.filter((k) => subject !== GERMAN || k !== 'capital');
  return language?.equalLetters ? [...new Set<FormKind>([...known, 'letters'])] : [...known];
}

type Equal = readonly string[][] | undefined;

function involvedKinds(answer: string, solution: string, kinds: readonly FormKind[], equal: Equal): FormKind[] {
  const starts = sentenceStarts(solution);
  const others = (k: FormKind) => kinds.filter((x) => x !== k);
  const same = (only: readonly FormKind[]) =>
    normalise(answer, only, starts, equal) === normalise(solution, only, starts, equal);
  const needed = kinds.filter((k) => !same(others(k)));
  return needed.length ? needed : kindsThatCloseTheGap(answer, solution, kinds, starts, equal);
}

function kindsThatCloseTheGap(
  answer: string,
  solution: string,
  kinds: readonly FormKind[],
  starts: readonly number[],
  equal: Equal,
): FormKind[] {
  let given = answer,
    expected = solution;
  return kinds.filter((k) => {
    const before = distance(given, expected);
    given = normalise(given, [k], starts, equal);
    expected = normalise(expected, [k], starts, equal);
    return distance(given, expected) < before;
  });
}

function formResult(answer: string, solution: string, kinds: readonly FormKind[], rules: CheckRules): CheckResult {
  const involved = involvedKinds(answer, solution, kinds, rules.language?.equalLetters);
  const strict = involved.find((k) => rules.strict?.includes(k));
  if (strict) return { ok: false, tag: FORM_RULES[strict].strictTag, hint: FORM_RULES[strict].strictHint };
  return {
    ok: true,
    tag: FORM_RULES[involved[0]].formTag,
    note: formNote(involved),
    diff: textDiff(answer, solution),
  };
}

const CASE_HINT = {
  noun: 'Fast! Achte auf Gross- und Kleinschreibung: Nomen schreibt man gross.',
  neutral: 'Fast! Achte auf Gross- und Kleinschreibung.',
};

const isGerman = ({ subject, language }: CheckRules): boolean =>
  language ? sameLanguage(language.tag, APP_LANGUAGE) : subject === GERMAN;

function caseHint(answer: string, solution: string, rules: CheckRules): string {
  const kinds = FORM_KINDS.filter((k) => k !== 'capital');
  const equal = rules.language?.equalLetters;
  const plain = (s: string) => normalise(s, kinds, [], equal);
  const slips = caseSlips(plain(answer), plain(solution), sentenceStarts(solution));
  if (slips.atSentenceStartOnly) return FORM_RULES.capital.strictHint;
  return isGerman(rules) && slips.missingCapital ? CASE_HINT.noun : CASE_HINT.neutral;
}
const APOSTROPHE_HINT = "Fast! Hier fehlt ein Apostroph (').";

export function checkWord(answer: string, solutions: string[], rules: CheckRules = {}): CheckResult {
  const given = tidy(answer),
    tidied = solutions.map(tidy);
  if (!given) return { ok: false, hint: WRITE_SOMETHING };
  if (tidied.includes(given)) return { ok: true };
  const kinds = formKindsFor(rules),
    equal = rules.language?.equalLetters;
  const same = tidied.findIndex((s) => {
    const starts = sentenceStarts(s);
    return normalise(given, kinds, starts, equal) === normalise(s, kinds, starts, equal);
  });
  if (same >= 0) return formResult(given, tidied[same], kinds, rules);
  const lower = normalise(given, kinds, [], equal).toLowerCase(),
    correct = tidied.map((s) => normalise(s, kinds, [], equal).toLowerCase());
  const caseOnly = correct.indexOf(lower);
  if (caseOnly >= 0) return { ok: false, tag: 'Gross/klein', hint: caseHint(given, tidied[caseOnly], rules) };
  if (correct.some((c) => apostrophes(c) > apostrophes(lower) && withoutApostrophes(c) === withoutApostrophes(lower)))
    return { ok: false, tag: 'Apostroph', hint: APOSTROPHE_HINT };
  return mistakeIn(lower, correct, rules.language);
}

const DEFAULT_ACCENT_HINT = 'Fast! Nur die Akzente stimmen noch nicht: é, è, ê, à, ç oder œ?';
const ACCENT_LETTERS_SHOWN = 8;

const anyOf = (texts: readonly string[]): string =>
  texts.length > 1 ? `${texts.slice(0, -1).join(', ')} oder ${texts.at(-1)}` : (texts[0] ?? '');

function accentHint(language: LanguageRules | undefined): string {
  if (!language) return DEFAULT_ACCENT_HINT;
  const accented = (language.letters ?? []).filter((l) => withoutAccentMarks(l) !== l).slice(0, ACCENT_LETTERS_SHOWN);
  return accented.length
    ? `Fast! Nur die Akzente stimmen noch nicht: ${anyOf(accented)}?`
    : 'Fast! Nur die Akzente stimmen noch nicht.';
}

function mistakeIn(a: string, correct: string[], language: LanguageRules | undefined): CheckResult {
  const groups = language?.articles ?? DEFAULT_ARTICLES;
  const articles = groups.flat();
  const withoutAccents = (s: string) => withoutAccentMarks(s).replace(/œ/g, 'oe');
  const [articleA, restA] = splitArticle(a, articles);
  let best = correct[0],
    bestDistance = Infinity;
  for (const c of correct) {
    const d = distance(withoutAccents(splitArticle(c, articles)[1]), withoutAccents(restA));
    if (d < bestDistance) {
      bestDistance = d;
      best = c;
    }
  }
  const [articleB, restB] = splitArticle(best, articles);
  const determiners = groups.slice(1).find((g) => g.includes(articleB));
  if (withoutAccents(a) === withoutAccents(best)) return { ok: false, tag: 'Akzent', hint: accentHint(language) };
  if (withoutAccents(a).replace(/-/g, ' ') === withoutAccents(best).replace(/-/g, ' '))
    return { ok: false, tag: 'Bindestrich', hint: 'Fast! Es fehlt ein Bindestrich (-).' };
  if (articleB && !articleA && withoutAccents(restA) === withoutAccents(restB))
    return {
      ok: false,
      tag: 'Begleiter fehlt',
      hint: determiners
        ? `Das Wort stimmt. Es fehlt noch ${anyOf(determiners)} davor.`
        : 'Das Wort stimmt. Es fehlt noch der Begleiter davor.',
    };
  if (articleB && articleA && articleA !== articleB && withoutAccents(restA) === withoutAccents(restB))
    return {
      ok: false,
      tag: 'Begleiter verwechselt',
      hint: 'Das Wort stimmt, aber der Begleiter nicht. Männlich, weiblich oder Mehrzahl?',
    };
  if (bestDistance <= 2 && restB.length > 3)
    return { ok: false, tag: 'Rechtschreibung', hint: 'Fast! Ein, zwei Buchstaben stimmen noch nicht.' };
  return { ok: false, tag: UNSPECIFIC_TAG, hint: '' };
}

export function checkNumber(answer: string, solution: string): CheckResult {
  const toNumber = (s: string) => Number(String(s).trim().replace(',', '.'));
  const a = toNumber(answer);
  if (String(answer).trim() === '' || Number.isNaN(a))
    return { ok: false, hint: 'Schreib eine Zahl, zum Beispiel 0.45.' };
  return { ok: Math.abs(a - toNumber(solution)) < 1e-9 };
}
