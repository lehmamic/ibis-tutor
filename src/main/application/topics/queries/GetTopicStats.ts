import { z } from 'zod';

import { addDays } from '../../../../shared/contracts/dates.ts';
import type { TopicStat, TopicStatsView } from '../../../../shared/views/topicStats.ts';
import type { Session } from '../../../domain/kids/types.ts';
import { stumblingBlocks } from '../../../domain/progress/stumblingBlocks.ts';
import { liveTopics } from '../../../domain/topics/scope.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { TopicDeps } from '../TopicDeps.ts';

// Why 21: a kid gets a new topic about every two weeks, so a topic nobody touched for three weeks is not
// current any more.
export const RECENT_DAYS = 21;

type Tally = Map<string, { right: number; all: number }>;

function taskRecord(sessions: Session[]): Tally {
  const record: Tally = new Map();
  for (const s of sessions)
    for (const t of s.tasks) {
      const id = t.taskId ?? t.wordId;
      if (!id) continue;
      const r = record.get(id) ?? { right: 0, all: 0 };
      r.all++;
      if (t.correct) r.right++;
      record.set(id, r);
    }
  return record;
}

const solveRate = (ids: string[], record: Tally): number | null => {
  let right = 0;
  let all = 0;
  for (const id of ids) {
    const r = record.get(id);
    if (r) {
      right += r.right;
      all += r.all;
    }
  }
  return all ? right / all : null;
};

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetTopicStatsQuery = defineQuery<TopicStatsView>()('GetTopicStats', schema);

export class GetTopicStatsQueryHandler implements RequestHandler<Input, TopicStatsView> {
  private readonly deps: Pick<TopicDeps, 'topics' | 'goals' | 'content' | 'usage' | 'clock'>;

  constructor(deps: Pick<TopicDeps, 'topics' | 'goals' | 'content' | 'usage' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<TopicStatsView> {
    const [book, goalBook, content, activity] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.content.read(kidId),
      this.deps.usage.activity(kidId),
    ]);
    const all = book.list();
    const today = this.deps.clock.today();
    const { tasks, words } = content;
    const { sessions, inbox, subjects } = activity;
    const goals = goalBook.goals.map((g) => g.state);
    const material = activity.material.filter((m) => m.status !== 'rejected' && m.status !== 'failed');
    const record = taskRecord(sessions);
    const tid = (id?: string) => canonical(all, id)?.id;
    const topicOf = new Map([...tasks, ...words].filter((x) => x.topicId).map((x) => [x.id, tid(x.topicId)]));
    const last = new Map<string, string>();
    const touch = (id: string | undefined, day: string) => {
      if (id && day > (last.get(id) ?? '')) last.set(id, day);
    };
    for (const m of material) touch(tid(m.topicId), m.created.slice(0, 10));
    for (const s of sessions)
      for (const x of s.tasks) touch(topicOf.get(x.taskId ?? x.wordId ?? ''), s.date.slice(0, 10));

    const view: TopicStatsView = {};
    for (const t of liveTopics(all)) {
      const own = tasks.filter((x) => tid(x.topicId) === t.id);
      const ownWords = words.filter((x) => tid(x.topicId) === t.id);
      const ids = new Set([...own, ...ownWords].map((x) => x.id));
      const fromPractice = stumblingBlocks(
        sessions.map((s) => ({ ...s, tasks: s.tasks.filter((x) => ids.has(x.taskId ?? x.wordId ?? '')) })),
        t.subject,
      );
      const currentBlocks = new Set(subjects.find((s) => s.id === t.subject)?.stumblingBlocks ?? []);
      const fromSheets = [
        ...new Set(
          inbox
            .filter((j) => j.status === 'approved' && tid(j.topicId) === t.id)
            .flatMap((j) => j.result?.stumblingBlocks ?? []),
        ),
      ].filter((b) => currentBlocks.has(b));
      const ownGoals = goals.filter(
        (g) => g.status === 'active' && g.subject === t.subject && (g.topicIds ?? []).some((id) => tid(id) === t.id),
      );
      const lastActive = [last.get(t.id) ?? '', (t.created ?? '').slice(0, 10)].sort().at(-1)!;
      const current =
        t.status === 'active' &&
        (lastActive >= addDays(today, -RECENT_DAYS) || ownGoals.some((g) => !!g.targetDate && g.targetDate >= today));
      const tagRates: TopicStat['tagRates'] = {};
      for (const tag of new Set(own.map((x) => x.topic)))
        tagRates[tag] = solveRate(
          own.filter((x) => x.topic === tag).map((x) => x.id),
          record,
        );
      view[t.id] = {
        taskIds: own.map((x) => x.id),
        wordIds: ownWords.map((x) => x.id),
        materialIds: material.filter((m) => tid(m.topicId) === t.id).map((m) => m.id),
        goalIds: ownGoals.map((g) => g.id),
        blocks: { fromPractice, fromSheets },
        lastActive,
        current,
        rate: solveRate([...ids], record),
        tagRates,
      };
    }
    return view;
  }
}
