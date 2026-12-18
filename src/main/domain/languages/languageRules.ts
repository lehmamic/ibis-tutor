import { ofLanguage } from './languageTag.ts';
import type { LanguageProfile, LanguageRules, LanguageTag } from './types.ts';

export function languageRules(
  languages: readonly LanguageProfile[] | undefined,
  tag: LanguageTag | undefined,
): LanguageRules | undefined {
  const profile = tag ? ofLanguage(languages, tag) : undefined;
  if (!profile) return undefined;
  const { letters, form, equalLetters, articles } = profile;
  return {
    tag: profile.tag,
    ...(letters ? { letters } : {}),
    ...(form ? { form } : {}),
    ...(equalLetters ? { equalLetters } : {}),
    ...(articles ? { articles } : {}),
  };
}
