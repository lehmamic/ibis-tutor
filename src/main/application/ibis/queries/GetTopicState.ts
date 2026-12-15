import { z } from 'zod';

import { liveTopics, practiceScope } from '../../../domain/topics/scope.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import type { TopicProps } from '../../../domain/topics/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { learnerFacts } from '../../methods/learnerFacts.ts';
import { type TopicState, topicState } from '../../methods/topicState.ts';
import { filledText, kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';

// Why 200: the first answer to an item can lie far back; 200 sessions are months of practice.
export const STATE_SESSIONS = 200;
const MAX_TOPICS = 10;

export const topicStateArgs = { topicId: filledText(60), goalId: filledText(60), stepId: filledText(60) };

const schema = z.object({
  kidId,
  token,
  args: z
    .object(topicStateArgs)
    .refine((a) => !!(a.topicId || a.goalId || a.stepId), 'Send a topicId, goalId or stepId (ids from get_overview).'),
});
type Input = z.output<typeof schema>;

export const GetTopicStateQuery = defineQuery<TopicState[]>()('GetTopicState', schema);

export class GetTopicStateQueryHandler implements RequestHandler<Input, TopicState[]> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, args }: Input): Promise<TopicState[]> {
    const [book, goals, content, sessions] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.record.read(kidId),
      this.deps.sessions.recent(kidId, STATE_SESSIONS),
    ]);
    const topics = book.list();
    const asked = askedTopics(topics, goals, args);
    const facts = await learnerFacts(this.deps, kidId, topics, { content, subjects: content.subjects });
    const source = {
      methods: this.deps.methods,
      topics,
      content,
      states: content.states,
      sessions,
      today: this.deps.clock.today(),
      ...facts,
    };
    return asked.slice(0, MAX_TOPICS).map((t) => topicState(source, t));
  }
}

type Goals = Awaited<ReturnType<IbisDeps['goals']['read']>>;

function askedTopics(topics: TopicProps[], goals: Goals, args: Input['args']): TopicProps[] {
  if (args.topicId) {
    const topic = canonical(topics, args.topicId);
    if (!topic) throw new Error(`Unknown topic ${args.topicId}. Use a topic id from get_overview.`);
    return [topic];
  }
  const step = args.stepId ? goals.step(args.stepId) : undefined;
  if (args.stepId && !step) throw new Error(`Unknown step ${args.stepId}.`);
  const goal = goals.goal(step ? step.goalId : args.goalId);
  if (!step && !goal) throw new Error(`Unknown goal ${args.goalId}. Use a goal id from get_overview.`);
  const subject = step?.state.subject ?? goal!.subject;
  const ids = practiceScope(topics, step?.state, goal?.state).topicIds;
  return liveTopics(topics).filter((t) => t.subject === subject && (!ids.length || ids.includes(t.id)));
}
