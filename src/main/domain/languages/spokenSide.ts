import { ofLanguage } from './languageTag.ts';
import type { LanguageProfile, LanguageTag } from './types.ts';

export type TwoSided = { question: string; answer: string; questionLang?: LanguageTag; answerLang?: LanguageTag };

export type SpokenSide = {
  lang: LanguageTag;
  text: string;
  meanings: string[];
  meaningLang?: LanguageTag;
};

export const alternatives = (text: string): string[] =>
  text
    .split('|')
    .map((t) => t.trim())
    .filter(Boolean);

// Why only the first alternative is spoken: a dictation has exactly one text, the one the child hears.
export function spokenSide(
  word: TwoSided,
  languages: readonly Pick<LanguageProfile, 'tag'>[] | undefined,
): SpokenSide | null {
  const { question, answer, questionLang, answerLang } = word;
  if (answerLang && ofLanguage(languages, answerLang)) return side(answerLang, answer, question, questionLang);
  if (questionLang && ofLanguage(languages, questionLang)) return side(questionLang, question, answer, answerLang);
  return null;
}

function side(
  lang: LanguageTag,
  spoken: string,
  meaning: string,
  meaningLang: LanguageTag | undefined,
): SpokenSide | null {
  const [text] = alternatives(spoken);
  const meanings = alternatives(meaning);
  return text && meanings.length ? { lang, text, meanings, ...(meaningLang ? { meaningLang } : {}) } : null;
}
