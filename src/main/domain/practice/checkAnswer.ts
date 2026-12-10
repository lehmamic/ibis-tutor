// checkAnswer.ts – Is the answer right? And if not: what exactly is wrong? The one check for practising alone, with
// Ibis and for a returned worksheet.
//
// Ibis does not only say "wrong", it helps: "only the accent is missing" or "le and la mixed up".
// This logic comes from the Lernstation.
import type { CheckResult, PracticeTask } from './types.ts';

export type { CheckResult };

export const WRITE_SOMETHING = 'Schreib etwas hin, auch wenn du unsicher bist.';

// Checks an answer to a task by its kind: a choice must be the first solution, a number is a number, a word is a word.
export function checkAnswer(task: Pick<PracticeTask, 'kind' | 'solutions'>, answer: string): CheckResult {
  if (task.kind === 'choice') return { ok: answer === task.solutions[0] };
  return task.kind === 'number' ? checkNumber(answer, task.solutions[0]) : checkWord(answer, task.solutions);
}

// Simplify an answer: lowercase, the same apostrophe everywhere, "oe" counts as "œ", no punctuation.

export function simplify(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[’`´‘]/g, "'")
    .replace(/oe/g, 'œ')
    .replace(/[.!?,;:…]/g, ' ')
    .replace(/\s*'\s*/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b([lcdjmnst]) (?=[aeiouhéèêàâîôœ])/g, "$1'"); // "l oncle" → "l'oncle"
}
const withoutAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe');
const ARTICLES = ["l'", 'le', 'la', 'les', 'un', 'une', 'mon', 'ma', 'mes', 'the', 'a', 'an', 'der', 'die', 'das'];
function splitArticle(s: string): [string, string] {
  if (s.startsWith("l'")) return ["l'", s.slice(2)];
  const i = s.indexOf(' '),
    first = i < 0 ? s : s.slice(0, i);
  return ARTICLES.includes(first) && i > 0 ? [first, s.slice(i + 1)] : ['', s];
}

// How many letters must change to get from a to b? (Levenshtein distance)
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// Checks a word answer against a list of correct solutions.
export function checkWord(answer: string, solutions: string[]): CheckResult {
  const a = simplify(answer),
    correct = solutions.map(simplify);
  if (!a) return { ok: false, hint: WRITE_SOMETHING };
  if (correct.includes(a)) return { ok: true };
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
  return { ok: false, tag: 'Wort', hint: '' };
}

// Checks a number. Comma and point are both allowed, and 1.40 equals 1.4.
export function checkNumber(answer: string, solution: string): CheckResult {
  const toNumber = (s: string) => Number(String(s).trim().replace(',', '.'));
  const a = toNumber(answer);
  if (String(answer).trim() === '' || Number.isNaN(a))
    return { ok: false, hint: 'Schreib eine Zahl, zum Beispiel 0.45.' };
  return { ok: Math.abs(a - toNumber(solution)) < 1e-9 };
}
