import { isFormKind } from '../practice/formKinds.ts';
import { languageName, languageTag, ofLanguage, sameLanguage, scriptOf } from './languageTag.ts';
import type { LanguageProfile, LanguageTag } from './types.ts';

const MAX = { languages: 6, letters: 60, rows: 5, rowLetters: 16, groups: 10, perGroup: 12, word: 12 } as const;
const NAME_LENGTH = 40;
const PRONUNCIATION_LENGTH = 400;
const SCRIPT = /^[A-Z][a-z]{3}$/;

const graphemes = (s: string): string[] =>
  [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);

const texts = (x: unknown): string[] =>
  Array.isArray(x)
    ? x
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.normalize('NFC').trim())
        .filter(Boolean)
    : [];

const isLetter = (s: string): boolean => graphemes(s).length === 1;

const groupsOf = (x: unknown, fits: (s: string) => boolean): string[][] =>
  (Array.isArray(x) ? x : [])
    .slice(0, MAX.groups)
    .map((group) => [...new Set(texts(group).filter(fits))].slice(0, MAX.perGroup));

const filled = <K extends string, T>(key: K, list: T[]): Partial<Record<K, T[]>> =>
  list.length ? ({ [key]: list } as Record<K, T[]>) : {};

export const bareProfile = (tag: LanguageTag): LanguageProfile => {
  const script = scriptOf(tag);
  return { tag, name: languageName(tag), ...(script ? { script } : {}) };
};

export function cleanLanguageProfile(value: unknown): LanguageProfile | null {
  if (!value || typeof value !== 'object') return null;
  const x = value as Record<string, unknown>;
  const tag = languageTag(x.tag);
  if (!tag) return null;
  const bare = bareProfile(tag);
  const name = typeof x.name === 'string' ? x.name.trim().slice(0, NAME_LENGTH) : '';
  const pronunciation =
    typeof x.pronunciation === 'string' ? x.pronunciation.trim().slice(0, PRONUNCIATION_LENGTH) : '';
  const rows = texts(x.keyboard)
    .map((row) => graphemes(row.replace(/\s+/g, '')).slice(0, MAX.rowLetters).join(''))
    .filter(Boolean)
    .slice(0, MAX.rows);
  return {
    ...bare,
    ...(name ? { name } : {}),
    ...(typeof x.script === 'string' && SCRIPT.test(x.script) ? { script: x.script } : {}),
    ...filled('letters', [...new Set(texts(x.letters).filter(isLetter))].slice(0, MAX.letters)),
    ...filled('keyboard', rows),
    ...(Array.isArray(x.form) ? { form: [...new Set(x.form.filter(isFormKind))] } : {}),
    ...filled(
      'equalLetters',
      groupsOf(x.equalLetters, isLetter).filter((g) => g.length > 1),
    ),
    ...filled(
      'articles',
      groupsOf(x.articles, (s) => s.length <= MAX.word)
        .map((g) => g.map((s) => s.toLowerCase()))
        .filter((g) => g.length > 0),
    ),
    ...(pronunciation ? { pronunciation } : {}),
  };
}

export function cleanLanguageProfiles(value: unknown): LanguageProfile[] {
  const profiles: LanguageProfile[] = [];
  for (const raw of Array.isArray(value) ? value : []) {
    const profile = cleanLanguageProfile(raw);
    if (profile && !profiles.some((p) => sameLanguage(p.tag, profile.tag))) profiles.push(profile);
  }
  return profiles.slice(0, MAX.languages);
}

// Why a chosen voice survives: the parents chose it, everything else of a stored profile is cleaned like a new one.
export const storedLanguageProfiles = (value: unknown): LanguageProfile[] => {
  const raw = (Array.isArray(value) ? value : []) as ({ tag?: unknown; voice?: unknown } | null)[];
  return cleanLanguageProfiles(value).map((profile) => {
    const voice = raw.find((r) => languageTag(r?.tag) === profile.tag)?.voice;
    return typeof voice === 'string' && voice ? { ...profile, voice } : profile;
  });
};

export const isBareProfile = (p: LanguageProfile): boolean =>
  !p.letters && !p.keyboard && !p.form && !p.equalLetters && !p.articles && !p.pronunciation;

export const missingLanguages = (
  found: readonly LanguageProfile[],
  known: readonly LanguageProfile[] | undefined,
): LanguageProfile[] =>
  found.filter((p) => {
    const own = ofLanguage(known, p.tag);
    return !own || (isBareProfile(own) && !isBareProfile(p));
  });
