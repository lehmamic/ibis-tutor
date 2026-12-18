import { z } from 'zod';

import type { LessonAdvice } from '../../../domain/lessons/lessonAdvice.ts';
import { liveTopics, practiceScope } from '../../../domain/topics/scope.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import type { ResolvedLimit, TopicProps } from '../../../domain/topics/types.ts';
import { type SchoolWay, schoolWays } from '../../../domain/workspace/schoolWays.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { learnerFacts } from '../../methods/learnerFacts.ts';
import { STATE_SESSIONS, type TopicState, topicState } from '../../methods/topicState.ts';
import { filledText, kidId, token } from '../../schemas.ts';
import type { IbisDeps } from '../IbisDeps.ts';
import { topicLesson } from '../topicLesson.ts';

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

export type TopicStateWithLesson = TopicState & { lesson: LessonAdvice | null; schoolWays: SchoolWay[] };

export const GetTopicStateQuery = defineQuery<TopicStateWithLesson[]>()('GetTopicState', schema);

export class GetTopicStateQueryHandler implements RequestHandler<Input, TopicStateWithLesson[]> {
  private readonly deps: IbisDeps;

  constructor(deps: IbisDeps) {
    this.deps = deps;
  }

  async handle({ kidId, args }: Input): Promise<TopicStateWithLesson[]> {
    const [book, goals, content, sessions, lessons, notes] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.record.read(kidId),
      this.deps.sessions.recent(kidId, STATE_SESSIONS),
      this.deps.lessons.read(kidId),
      this.deps.notes.read(kidId),
    ]);
    const topics = book.list();
    const { asked, limit } = askedTopics(topics, goals, args);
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
    return asked.slice(0, MAX_TOPICS).map((t) => {
      const state = topicState(source, t, limit);
      return {
        ...state,
        lesson: topicLesson(lessons, topics, { id: t.id, practised: state.practised }, state.blocks),
        schoolWays: schoolWays(notes.list(), topics, { subjectId: t.subject, topicId: t.id }),
      };
    });
  }
}

type Goals = Awaited<ReturnType<IbisDeps['goals']['read']>>;

type Asked = { asked: TopicProps[]; limit?: ResolvedLimit };

function askedTopics(topics: TopicProps[], goals: Goals, args: Input['args']): Asked {
  if (args.topicId) {
    const topic = canonical(topics, args.topicId);
    if (!topic) throw new Error(`Unknown topic ${args.topicId}. Use a topic id from get_overview.`);
    return { asked: [topic] };
  }
  const step = args.stepId ? goals.step(args.stepId) : undefined;
  if (args.stepId && !step) throw new Error(`Unknown step ${args.stepId}.`);
  const goal = goals.goal(step ? step.goalId : args.goalId);
  if (!step && !goal) throw new Error(`Unknown goal ${args.goalId}. Use a goal id from get_overview.`);
  const subject = step?.state.subject ?? goal!.subject;
  const { topicIds: ids, limit } = practiceScope(topics, step?.state, goal?.state);
  const asked = liveTopics(topics).filter((t) => t.subject === subject && (!ids.length || ids.includes(t.id)));
  return { asked, ...(limit ? { limit } : {}) };
}
