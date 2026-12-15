import { byMethod } from '../../domain/methods/itemGroups.ts';
import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import type { ItemStates, MethodSummary } from '../../domain/methods/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { type LearningContent, learningItems } from './learningItems.ts';

const NOTHING: MethodSummary = { total: 0, practised: 0, due: 0, secure: 0, dueSecure: 0 };

export type SummarySource = {
  methods: MethodToolbox;
  topics: readonly TopicProps[];
  states: ItemStates;
  today: string;
};

export function learningSummary(
  { methods, topics, states, today }: SummarySource,
  content: LearningContent,
): MethodSummary {
  return byMethod(learningItems(content), topics, methods)
    .map(({ method, items }) => method.summary(items, states, today))
    .reduce(
      (sum, s) => ({
        total: sum.total + s.total,
        practised: sum.practised + s.practised,
        due: sum.due + s.due,
        secure: sum.secure + s.secure,
        dueSecure: sum.dueSecure + s.dueSecure,
      }),
      NOTHING,
    );
}
