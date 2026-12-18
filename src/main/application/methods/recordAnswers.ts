import type { Direction } from '../../domain/languages/types.ts';
import { byTopic, itemIdOf, type TopicItems } from '../../domain/methods/itemGroups.ts';
import type { ItemAnswer } from '../../domain/methods/LearningStates.ts';
import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import { type LearningProgress, NO_PROGRESS } from '../../domain/methods/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { ILearningStateRepository } from '../abstractions/ILearningStateRepository.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';
import { allDirections, type LearningContent, learningItems } from './learningItems.ts';

export type RecordDeps = {
  topics: Pick<ITopicRepository, 'read'>;
  learning: Pick<ILearningStateRepository, 'load'>;
  methods: MethodToolbox;
  clock: Pick<IClock, 'today'>;
};

type Answered = { wordId?: string; direction?: Direction; taskId?: string; correct: boolean };

// Why more than the items of now: an answer already given counts even when listening was turned off meanwhile.
export function answeredTopics(
  methods: MethodToolbox,
  topics: readonly TopicProps[],
  content: LearningContent,
  answers: readonly ItemAnswer[],
): TopicItems[] {
  const items = learningItems(content);
  const here = new Set(items.map((i) => i.id));
  const missing = new Set(answers.map((a) => a.itemId).filter((id) => !here.has(id)));
  const turnedOff = missing.size ? learningItems(allDirections(content)).filter((i) => missing.has(i.id)) : [];
  return byTopic([...items, ...turnedOff], topics, methods);
}

export async function recordAnswers(
  deps: RecordDeps,
  kidId: string,
  content: LearningContent,
  answered: readonly Answered[],
  session: string | undefined,
): Promise<LearningProgress> {
  const answers = answered.flatMap((a): ItemAnswer[] => {
    const itemId = itemIdOf(a);
    return itemId ? [{ itemId, correct: a.correct }] : [];
  });
  if (!answers.length) return NO_PROGRESS;
  const [book, learning] = await Promise.all([deps.topics.read(kidId), deps.learning.load(kidId)]);
  return learning.record({
    answers,
    topics: answeredTopics(deps.methods, book.list(), content, answers),
    today: deps.clock.today(),
    session,
  });
}
