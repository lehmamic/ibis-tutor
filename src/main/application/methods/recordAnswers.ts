import { byTopic, itemIdOf, type TopicItems } from '../../domain/methods/itemGroups.ts';
import type { ItemAnswer } from '../../domain/methods/LearningStates.ts';
import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { ILearningStateRepository } from '../abstractions/ILearningStateRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';
import { type LearningContent, learningItems } from './learningItems.ts';

export type RecordDeps = {
  topics: Pick<ITopicRepository, 'read'>;
  learning: Pick<ILearningStateRepository, 'load'>;
  methods: MethodToolbox;
  clock: Pick<IClock, 'today'>;
};

type Answered = { wordId?: string; taskId?: string; correct: boolean };

export const answeredTopics = (
  methods: MethodToolbox,
  topics: readonly TopicProps[],
  content: LearningContent,
): TopicItems[] => byTopic(learningItems(content), topics, methods);

export async function recordAnswers(
  deps: RecordDeps,
  kidId: string,
  content: LearningContent,
  answered: readonly Answered[],
  session: string | undefined,
): Promise<void> {
  const answers = answered.flatMap((a): ItemAnswer[] => {
    const itemId = itemIdOf(a);
    return itemId ? [{ itemId, correct: a.correct }] : [];
  });
  if (!answers.length) return;
  const [book, learning] = await Promise.all([deps.topics.read(kidId), deps.learning.load(kidId)]);
  learning.record({
    answers,
    topics: answeredTopics(deps.methods, book.list(), content),
    today: deps.clock.today(),
    session,
  });
}
