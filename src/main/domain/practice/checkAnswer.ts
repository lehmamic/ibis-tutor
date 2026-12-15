import { caseSlips, FORM_KINDS, FORM_RULES, formNote, normalise, sentenceStarts } from './formKinds.ts';
import { textDiff } from './textDiff.ts';
import type { CheckResult, FormKind, PracticeTask } from './types.ts';

export type { CheckResult };

export const WRITE_SOMETHING = 'Schreib etwas hin, auch wenn du unsicher bist.';

export const GERMAN = 'de';

export type CheckRules = { subject?: string; strict?: readonly FormKind[] };

export const UNSPECIFIC_TAG = 'Wort';

export function checkAnswer(
  task: Pick<PracticeTask, 'kind' | 'solutions'> & Partial<Pick<PracticeTask, 'subject' | 'strict'>>,
  answer: string,
): CheckResult {
  if (task.kind === 'choice') return { ok: answer === task.solutions[0] };
  return task.kind === 'number'
    ? checkNumber(answer, task.solutions[0])
    : checkWord(answer, task.solutions, { subject: task.subject, strict: task.strict });
}

const tidy = (s: string): string =>
  String(s || '')
    .normalize('NFC')
    .replace(/[’`´‘]/g, "'")
    .trim();

export const simplify = (s: string): string => normalise(tidy(s).toLowerCase(), ['ligature', 'punctuation', 'spacing']);

const withoutAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe');
const withoutApostrophes = (s: string) => s.replace(/['\s]/g, '');
const apostrophes = (s: string) => s.split("'").length - 1;
const ARTICLES = ["l'", 'le', 'la', 'les', 'un', 'une', 'mon', 'ma', 'mes', 'the', 'a', 'an', 'der', 'die', 'das'];
function splitArticle(s: string): [string, string] {
  if (s.startsWith("l'")) return ["l'", s.slice(2)];
  const i = s.indexOf(' '),
    first = i < 0 ? s : s.slice(0, i);
  return ARTICLES.includes(first) && i > 0 ? [first, s.slice(i + 1)] : ['', s];
}

export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const formKindsFor = (subject: string | undefined): FormKind[] =>
  subject === GERMAN ? FORM_KINDS.filter((k) => k !== 'capital') : FORM_KINDS;

function involvedKinds(answer: string, solution: string, kinds: readonly FormKind[]): FormKind[] {
  const starts = sentenceStarts(solution);
  const others = (k: FormKind) => kinds.filter((x) => x !== k);
  const same = (only: readonly FormKind[]) => normalise(answer, only, starts) === normalise(solution, only, starts);
  const needed = kinds.filter((k) => !same(others(k)));
  return needed.length ? needed : kindsThatCloseTheGap(answer, solution, kinds, starts);
}

function kindsThatCloseTheGap(
  answer: string,
  solution: string,
  kinds: readonly FormKind[],
  starts: readonly number[],
): FormKind[] {
  let given = answer,
    expected = solution;
  return kinds.filter((k) => {
    const before = distance(given, expected);
    given = normalise(given, [k], starts);
    expected = normalise(expected, [k], starts);
    return distance(given, expected) < before;
  });
}

function formResult(answer: string, solution: string, kinds: readonly FormKind[], rules: CheckRules): CheckResult {
  const involved = involvedKinds(answer, solution, kinds);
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

function caseHint(answer: string, solution: string, subject: string | undefined): string {
  const kinds = FORM_KINDS.filter((k) => k !== 'capital');
  const slips = caseSlips(normalise(answer, kinds), normalise(solution, kinds), sentenceStarts(solution));
  if (slips.atSentenceStartOnly) return FORM_RULES.capital.strictHint;
  return subject === GERMAN && slips.missingCapital ? CASE_HINT.noun : CASE_HINT.neutral;
}
const APOSTROPHE_HINT = "Fast! Hier fehlt ein Apostroph (').";

export function checkWord(answer: string, solutions: string[], rules: CheckRules = {}): CheckResult {
  const given = tidy(answer),
    tidied = solutions.map(tidy);
  if (!given) return { ok: false, hint: WRITE_SOMETHING };
  if (tidied.includes(given)) return { ok: true };
  const kinds = formKindsFor(rules.subject);
  const same = tidied.findIndex((s) => {
    const starts = sentenceStarts(s);
    return normalise(given, kinds, starts) === normalise(s, kinds, starts);
  });
  if (same >= 0) return formResult(given, tidied[same], kinds, rules);
  const lower = normalise(given, kinds).toLowerCase(),
    correct = tidied.map((s) => normalise(s, kinds).toLowerCase());
  const caseOnly = correct.indexOf(lower);
  if (caseOnly >= 0) return { ok: false, tag: 'Gross/klein', hint: caseHint(given, tidied[caseOnly], rules.subject) };
  if (correct.some((c) => apostrophes(c) > apostrophes(lower) && withoutApostrophes(c) === withoutApostrophes(lower)))
    return { ok: false, tag: 'Apostroph', hint: APOSTROPHE_HINT };
  return mistakeIn(lower, correct);
}

function mistakeIn(a: string, correct: string[]): CheckResult {
  const [articleA, restA] = splitArticle(a);
  let best = correct[0],
    bestDistance = Infinity;
  for (const c of correct) {
    const d = distance(withoutAccents(splitArticle(c)[1]), withoutAccents(restA));
    if (d < bestDistance) {
      bestDistance = d;
      best = c;
    }
  }
  const [articleB, restB] = splitArticle(best);
  const possessive = ['mon', 'ma', 'mes'].includes(articleB);
  if (withoutAccents(a) === withoutAccents(best))
    return { ok: false, tag: 'Akzent', hint: 'Fast! Nur die Akzente stimmen noch nicht: é, è, ê, à, ç oder œ?' };
  if (withoutAccents(a).replace(/-/g, ' ') === withoutAccents(best).replace(/-/g, ' '))
    return { ok: false, tag: 'Bindestrich', hint: 'Fast! Es fehlt ein Bindestrich (-).' };
  if (articleB && !articleA && withoutAccents(restA) === withoutAccents(restB))
    return {
      ok: false,
      tag: 'Begleiter fehlt',
      hint: possessive
        ? 'Das Wort stimmt. Es fehlt noch mon, ma oder mes davor.'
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
