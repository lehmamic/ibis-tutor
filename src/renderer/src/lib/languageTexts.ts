import type { FormKind } from '../../../shared/views/content.ts';
import type { LanguageProfile } from '../../../shared/views/languages.ts';
import { languageName } from './voices.ts';

const SLIPS: Record<FormKind, string> = {
  punctuation: 'Satzzeichen',
  spacing: 'Abstände',
  ligature: 'oe statt œ',
  capital: 'Gross und klein am Satzanfang',
  accent: 'fehlende oder falsche Akzente',
  letters: 'gleichwertige Buchstaben',
};

const scriptName = (code: string): string => new Intl.DisplayNames(['de-CH'], { type: 'script' }).of(code) ?? code;

const listed = (groups: readonly (readonly string[])[], between: string): string =>
  groups.map((group) => group.join(between)).join(' · ');

export const languageTitle = (profile: LanguageProfile): string => profile.name || languageName(profile.tag);

export function languageFacts(profile: LanguageProfile): { label: string; text: string }[] {
  const { script, letters, form, equalLetters, articles, pronunciation } = profile;
  return [
    { label: 'Schrift', text: script ? scriptName(script) : '' },
    { label: 'Sonderzeichen', text: letters?.join(' ') ?? '' },
    { label: 'Zählt nur als Formfehler', text: form?.map((kind) => SLIPS[kind]).join(', ') ?? '' },
    { label: 'Gilt als gleich', text: equalLetters ? listed(equalLetters, ' = ') : '' },
    { label: 'Artikel', text: articles ? listed(articles, ', ') : '' },
    { label: 'Aussprache', text: pronunciation ?? '' },
  ].filter((fact) => fact.text);
}
