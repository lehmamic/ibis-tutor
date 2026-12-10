// GetTopicStats.ts – What the subject and practice pages show about each live topic (shared/views/topicStats.ts).
// The one place for these rules: the window only looks them up.
import { z } from 'zod';

import { addDays } from '../../../../shared/contracts/dates.ts';
import { stumblingBlocks } from '../../../../shared/views/progress.ts';
import { canonicalTopic, liveTopics } from '../../../../shared/views/topics.ts';
import type { TopicStat, TopicStatsView } from '../../../../shared/views/topicStats.ts';
import type { Session } from '../../../domain/kids/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { TopicDeps } from '../TopicDeps.ts';

// Levin gets a new topic about every two weeks: a topic nobody touched for three weeks is not current any more
// (it moves from the cards to a list). Nothing is saved for that; practising it again makes it current.
export const RECENT_DAYS = 21;

type Tally = Map<string, { right: number; all: number }>;

// How often each task or word was right on the first try in the recent sessions (by task or word id).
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
  private readonly deps: Pick<TopicDeps, 'topics' | 'goals' | 'content' | 'clock'>;

  constructor(deps: Pick<TopicDeps, 'topics' | 'goals' | 'content' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<TopicStatsView> {
    const [book, goalBook, content] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.content.read(kidId),
    ]);
    const all = book.list();
    const today = this.deps.clock.today();
    const { tasks, words, sessions, inbox, subjects } = content;
    const goals = goalBook.goals.map((g) => g.state);
    const material = content.material.filter((m) => m.status !== 'rejected' && m.status !== 'failed'); // rejected or withdrawn material is not part of a topic
    const record = taskRecord(sessions);
    const tid = (id?: string) => canonicalTopic(all, id)?.id; // an old id of a merged topic counts for the topic it went into
    // When a topic was last worked on: made, new material, or practised (a session with one of its tasks or words).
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
      // Stumbling blocks: mistakes while practising its tasks and words, and blocks from its material (still current in the subject).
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
      // Goals of a topic: the goals that name it. A goal without topics is about the whole subject and shows on the
      // subject, not on each topic (its free lines are notes and decide nothing).
      const ownGoals = goals.filter(
        (g) => g.status === 'active' && g.subject === t.subject && (g.topicIds ?? []).some((id) => tid(id) === t.id),
      );
      const lastActive = [last.get(t.id) ?? '', (t.created ?? '').slice(0, 10)].sort().at(-1)!;
      // On a card: an active topic worked on in the last weeks, or with an exam ahead.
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
