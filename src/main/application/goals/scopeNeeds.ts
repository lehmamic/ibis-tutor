import type { GoalProps } from '../../domain/goals/types.ts';
import { minutesFor } from '../../domain/practice/amounts.ts';
import { inTopics, practiceScope, scopeItems } from '../../domain/topics/scope.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { audibleTasks, learningItems, listeningIn } from '../methods/learningItems.ts';
import type { GoalDeps } from './GoalDeps.ts';
import { scopeTopics } from './readiness.ts';

export type ScopeNeeds = { finalPassMinutes: number; topicOrder: string[] };

export type ScopeNeedsDeps = Pick<
  GoalDeps,
  'subjects' | 'topics' | 'content' | 'learning' | 'methods' | 'planSettings' | 'clock'
>;

type Goal = Pick<GoalProps, 'subject' | 'scope'>;

// Why gaps first: never practised content needs the overview before anything else, then what is due.
// Why loaded topics: a command that just added a topic passes its own book, which the repository does not hold yet.
export async function scopeNeeds(
  deps: ScopeNeedsDeps,
  kidId: string,
  goal: Goal,
  loaded?: readonly TopicProps[],
): Promise<ScopeNeeds> {
  const [topics, content, learning, settings, subjects] = await Promise.all([
    loaded ?? deps.topics.read(kidId).then((book) => book.list()),
    deps.content.read(kidId),
    deps.learning.read(kidId),
    deps.planSettings.read(kidId),
    deps.subjects.read(kidId),
  ]);
  const scope = practiceScope(topics, undefined, goal);
  const listening = listeningIn(subjects.list(), scope);
  const tasks = scopeItems(topics, goal.subject, scope, audibleTasks(content.tasks, listening), 'task');
  const words = scopeItems(topics, goal.subject, scope, content.words, 'word');
  const today = deps.clock.today();
  const gaps = scopeTopics(topics, goal.subject, scope).map((topic) => {
    const own = <T extends { topicId?: string }>(list: readonly T[]): T[] =>
      list.filter((x) => inTopics(topics, [topic.id], x.topicId));
    const items = learningItems({
      tasks: own(tasks),
      words: own(words),
      subjects: listening,
    });
    const summary = deps.methods.ofTopic(topic).summary(items, learning.states, today);
    return { id: topic.id, never: summary.total - summary.practised, due: summary.due };
  });
  return {
    finalPassMinutes: minutesFor(settings.amounts, { tasks: tasks.length, words: words.length }),
    topicOrder: gaps.sort((a, b) => b.never - a.never || b.due - a.due).map((g) => g.id),
  };
}
