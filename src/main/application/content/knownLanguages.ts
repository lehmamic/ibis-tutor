import { isBareProfile } from '../../domain/languages/cleanLanguageProfile.ts';
import type { LanguageProfile } from '../../domain/languages/types.ts';
import type { KnownLanguages } from '../abstractions/IAgentWork.ts';

export const knownLanguages = (languages: readonly LanguageProfile[] | undefined): KnownLanguages =>
  languages?.length ? { languages: languages.map((l) => ({ tag: l.tag, described: !isBareProfile(l) })) } : {};
