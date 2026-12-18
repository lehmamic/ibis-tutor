import type { LanguageProfile, LanguageTag } from '../../../shared/views/languages.ts';

export type Voice = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService' | 'voiceURI'>;

const APP_LANGUAGE = 'de-CH';
const GOOD = /\((enhanced|premium|erweitert|verbessert)\)/i;
// Why by name: macOS marks its joke voices nowhere, and they come first in the alphabet.
const NOVELTY =
  /^(albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo|fred|good news|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox)\b/i;

const normal = (tag: string): string => tag.replaceAll('_', '-').toLowerCase();
const baseOf = (tag: string): string => normal(tag).split('-')[0];

export const sameLanguage = (a: string, b: string): boolean => baseOf(a) === baseOf(b);
export const isForeign = (tag: LanguageTag | undefined): tag is LanguageTag =>
  !!tag && !sameLanguage(tag, APP_LANGUAGE);

export const languageName = (tag: LanguageTag): string =>
  new Intl.DisplayNames([APP_LANGUAGE], { type: 'language' }).of(baseOf(tag)) ?? tag;

export const ownName = (tag: LanguageTag): string =>
  new Intl.DisplayNames([tag], { type: 'language' }).of(baseOf(tag)) ?? tag;

export const profileOf = (
  languages: readonly LanguageProfile[] | undefined,
  tag: LanguageTag | undefined,
): LanguageProfile | undefined =>
  tag === undefined
    ? undefined
    : (languages?.find((l) => l.tag === tag) ?? languages?.find((l) => sameLanguage(l.tag, tag)));

const isChosen = (v: Voice, chosen: string | undefined) => !!chosen && (v.voiceURI === chosen || v.name === chosen);

// Why only local voices: the others send the text over the internet.
export function rankVoices<V extends Voice>(voices: readonly V[], tag: LanguageTag, chosen?: string): V[] {
  const points = (v: V) =>
    (isChosen(v, chosen) ? 100 : 0) +
    (NOVELTY.test(v.name) ? 0 : 10) +
    (normal(v.lang) === normal(tag) ? 4 : 0) +
    (GOOD.test(v.name) ? 2 : 0);
  return voices
    .filter((v) => v.localService && sameLanguage(v.lang, tag))
    .map((v, at) => ({ v, at, points: points(v) }))
    .sort((a, b) => b.points - a.points || a.at - b.at)
    .map(({ v }) => v);
}

export const spokenText = (text: string): string => text.replace(/_{2,}/g, ' … ');
