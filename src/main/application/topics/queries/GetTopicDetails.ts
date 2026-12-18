import { z } from 'zod';

import type { ItemAnswerView, TopicDetailsView, TopicItemView } from '../../../../shared/views/topicStats.ts';
import type { Session } from '../../../domain/kids/types.ts';
import { itemIdOf } from '../../../domain/methods/itemGroups.ts';
import { baseItemId } from '../../../domain/methods/stumblingBlocks.ts';
import type { ItemStates } from '../../../domain/methods/types.ts';
import { formatNumber } from '../../../domain/records/LearningRecordLog.ts';
import type { LearningRecord } from '../../../domain/records/types.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { learnerFacts } from '../../methods/learnerFacts.ts';
import { heardItems } from '../../methods/learningItems.ts';
import { readableSessions } from '../../methods/topicBlocks.ts';
import { STATE_SESSIONS, topicState } from '../../methods/topicState.ts';
import { kidId, requiredText } from '../../schemas.ts';
import { plainQuestion } from '../../worksheets/plainQuestion.ts';
import type { TopicDeps } from '../TopicDeps.ts';
import { topicStateView } from '../topicStateView.ts';

type Deps = Pick<
  TopicDeps,
  | 'topics'
  | 'content'
  | 'learning'
  | 'methods'
  | 'sessions'
  | 'jobs'
  | 'subjects'
  | 'ratings'
  | 'records'
  | 'notes'
  | 'clock'
>;

const schema = z.object({ kidId, topicId: requiredText(60) });
type Input = z.output<typeof schema>;

export const GetTopicDetailsQuery = defineQuery<TopicDetailsView>()('GetTopicDetails', schema, {
  access: 'parents',
});

function answersOf(sessions: readonly Session[]): Map<string, ItemAnswerView[]> {
  const byItem = new Map<string, ItemAnswerView[]>();
  for (const s of readableSessions(sessions).sort((a, b) => b.date.localeCompare(a.date)))
    for (const t of s.tasks) {
      const id = itemIdOf(t);
      if (!id) continue;
      const answer: ItemAnswerView = {
        date: s.date,
        mode: s.mode,
        correct: t.correct,
        attempts: t.attempts,
        ...(t.diagnosis ? { diagnosis: t.diagnosis } : {}),
      };
      byItem.set(baseItemId(id), [...(byItem.get(baseItemId(id)) ?? []), answer]);
    }
  return byItem;
}

const recordView = (r: LearningRecord) => ({
  id: formatNumber(r.number),
  kind: r.kind,
  title: r.title,
  text: r.text,
  created: r.created,
  ...(r.supersededBy === undefined ? {} : { supersededBy: formatNumber(r.supersededBy) }),
});

const latestFirst = (a: TopicItemView, b: TopicItemView) =>
  (b.answers[0]?.date ?? '').localeCompare(a.answers[0]?.date ?? '');

export class GetTopicDetailsQueryHandler implements RequestHandler<Input, TopicDetailsView> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, topicId }: Input): Promise<TopicDetailsView> {
    const [book, content, learning, sessions, subjects, log] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.content.read(kidId),
      this.deps.learning.read(kidId),
      this.deps.sessions.recent(kidId, STATE_SESSIONS),
      this.deps.subjects.read(kidId),
      this.deps.records.read(kidId),
    ]);
    const topics = book.list();
    const topic = canonical(topics, topicId);
    if (!topic) throw new Error(`Unknown topic ${topicId}.`);
    const facts = await learnerFacts(this.deps, kidId, topics, { content, subjects: subjects.list() });
    const states = learning.states;
    const learned = { tasks: content.tasks, words: content.words, subjects: subjects.list() };
    const today = this.deps.clock.today();
    const state = topicState(
      { methods: this.deps.methods, topics, content: learned, states, sessions, today, ...facts },
      topic,
    );
    const answers = answersOf(sessions);
    const own = <T extends { topicId?: string }>(list: readonly T[]) =>
      list.filter((x) => canonical(topics, x.topicId)?.id === topic.id);
    const items = [
      ...own(content.words).map((w) => itemView({ id: w.id, kind: 'word', question: w.question }, states, answers)),
      ...heardItems({ words: own(content.words), subjects: learned.subjects }).map(({ word, direction, item }) =>
        itemView({ id: item.id, kind: 'word', question: word.question, direction }, states, answers),
      ),
      ...own(content.tasks).map((t) =>
        itemView({ id: t.id, kind: 'task', question: plainQuestion(t) }, states, answers),
      ),
    ].sort(latestFirst);
    return {
      state: topicStateView(state),
      items,
      records: log
        .list()
        .filter((r) => r.topicIds.some((id) => canonical(topics, id)?.id === topic.id))
        .map(recordView),
    };
  }
}

function itemView(
  { id, kind, question, direction }: Pick<TopicItemView, 'id' | 'kind' | 'question' | 'direction'>,
  states: ItemStates,
  answers: ReadonlyMap<string, ItemAnswerView[]>,
): TopicItemView {
  const state = states[id];
  return {
    id,
    kind,
    question,
    ...(direction ? { direction } : {}),
    box: state ? state.box : null,
    last: state?.last ?? null,
    answers: answers.get(id) ?? [],
  };
}
