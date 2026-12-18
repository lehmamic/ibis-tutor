import type { LanguageTag } from './types.ts';

export const APP_LANGUAGE: LanguageTag = 'de-CH';

// Why this shape: «deutsch» is a well-formed tag too, but no language has such a code.
const REAL_LANGUAGE = /^(?!und|mul|zxx|mis)[a-z]{2,3}(-|$)/;

export function languageTag(value: unknown): LanguageTag | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const [tag] = Intl.getCanonicalLocales(value.trim().replaceAll('_', '-'));
    return tag && REAL_LANGUAGE.test(tag) ? tag : undefined;
  } catch {
    // Why silent: an invalid tag from outside is dropped, never guessed.
    return undefined;
  }
}

const baseOf = (tag: LanguageTag): string => tag.split('-')[0].toLowerCase();

export const sameLanguage = (a: LanguageTag | undefined, b: LanguageTag | undefined): boolean =>
  !!a && !!b && baseOf(a) === baseOf(b);

export const isForeign = (tag: LanguageTag | undefined): tag is LanguageTag =>
  !!tag && !sameLanguage(tag, APP_LANGUAGE);

export const ofLanguage = <T extends { tag: LanguageTag }>(
  list: readonly T[] | undefined,
  tag: LanguageTag | undefined,
): T | undefined => list?.find((l) => l.tag === tag) ?? list?.find((l) => sameLanguage(l.tag, tag));

export const languageName = (tag: LanguageTag): string =>
  new Intl.DisplayNames([APP_LANGUAGE], { type: 'language' }).of(baseOf(tag)) ?? tag;

export const scriptOf = (tag: LanguageTag): string | undefined => new Intl.Locale(tag).maximize().script;
