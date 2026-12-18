import type { Word } from '../../../shared/views/content.ts';
import type { LanguageProfile, LanguageTag } from '../../../shared/views/languages.ts';
import { sameLanguage } from './voices.ts';

const ROW = 11;

export type Keys = { kind: 'letters'; letters: string[] } | { kind: 'keyboard'; rows: string[][] };

const graphemes = (s: string): string[] =>
  [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);

const inRows = (letters: string[]): string[][] =>
  Array.from({ length: Math.ceil(letters.length / ROW) }, (_, i) => letters.slice(i * ROW, (i + 1) * ROW));

function lettersOfWords(words: readonly Word[], tag: LanguageTag): string[] {
  const texts = words.flatMap((w) => [
    ...(w.questionLang && sameLanguage(w.questionLang, tag) ? [w.question] : []),
    ...(w.answerLang && sameLanguage(w.answerLang, tag) ? [w.answer] : []),
  ]);
  const letters = new Set(graphemes(texts.join('').toLocaleLowerCase(tag)).filter((g) => /^\p{L}\p{M}*$/u.test(g)));
  return [...letters].sort(new Intl.Collator(tag).compare);
}

export function keysFor(profile: LanguageProfile | undefined, words: readonly Word[]): Keys | null {
  if (!profile) return null;
  if ((profile.script ?? 'Latn') === 'Latn')
    return profile.letters?.length ? { kind: 'letters', letters: profile.letters } : null;
  if (profile.keyboard?.length) return { kind: 'keyboard', rows: profile.keyboard.map(graphemes) };
  const letters = profile.letters?.length ? profile.letters : lettersOfWords(words, profile.tag);
  return letters.length ? { kind: 'keyboard', rows: inRows(letters) } : null;
}

export type Edit = { value: string; caret: number };

export const insertAt = (value: string, start: number, end: number, text: string): Edit => ({
  value: value.slice(0, start) + text + value.slice(end),
  caret: start + text.length,
});

export function eraseAt(value: string, start: number, end: number): Edit {
  if (start !== end) return insertAt(value, start, end, '');
  const before = graphemes(value.slice(0, start)).slice(0, -1).join('');
  return { value: before + value.slice(start), caret: before.length };
}
