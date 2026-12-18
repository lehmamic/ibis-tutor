import type { Task } from '../content/types.ts';
import { bareProfile } from './cleanLanguageProfile.ts';
import { isForeign, ofLanguage } from './languageTag.ts';
import type { LanguageProfile, LanguageTag } from './types.ts';

type Tagged = {
  words: readonly { questionLang?: LanguageTag; answerLang?: LanguageTag }[];
  tasks: readonly Pick<Task, 'question' | 'answerLang' | 'listen'>[];
};

const taskTags = ({ question, answerLang, listen }: Tagged['tasks'][number]) => [
  answerLang,
  ...question.map((p) => (typeof p === 'string' ? undefined : p.lang)),
  listen?.lang,
];

// Why only foreign ones: German explanations are in every material; a German subject names its language itself.
export function resultLanguages({ words, tasks }: Tagged, described: readonly LanguageProfile[]): LanguageProfile[] {
  const counts = new Map<LanguageTag, number>();
  for (const tag of [...words.flatMap((w) => [w.questionLang, w.answerLang]), ...tasks.flatMap(taskTags)])
    if (isForeign(tag)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const found: LanguageProfile[] = [];
  for (const [tag] of [...counts].sort((a, b) => b[1] - a[1]))
    if (!ofLanguage(found, tag)) found.push(ofLanguage(described, tag) ?? bareProfile(tag));
  return found;
}
