import { z } from 'zod';

import { addDays, daysBetween } from '../../../../shared/contracts/dates.ts';
import type { TopicPart, TopicStatsView } from '../../../../shared/views/topicStats.ts';
import { nextExam } from '../../../domain/goals/stepRules.ts';
import type { Session } from '../../../domain/kids/types.ts';
import { resultBand } from '../../../domain/progress/resultBand.ts';
import { practiceBlocks, sheetBlocks, SHOWN_PRACTICE_BLOCKS } from '../../../domain/progress/stumblingBlocks.ts';
import { liveTopics } from '../../../domain/topics/scope.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import type { TopicProps } from '../../../domain/topics/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { learningSummary } from '../../methods/learningSummary.ts';
import { kidId } from '../../schemas.ts';
import { topicActivity } from '../topicActivity.ts';
import type { TopicDeps } from '../TopicDeps.ts';

type Deps = Pick<
  TopicDeps,
  'topics' | 'goals' | 'content' | 'clock' | 'sessions' | 'materials' | 'jobs' | 'subjects' | 'learning' | 'methods'
>;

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

// Why a few resting topics: a subject without a current topic still offers something to practise at once.
const RESTING_TILES = 3;

function markTiles(topics: TopicProps[], view: TopicStatsView): void {
  const latestFirst = (a: TopicProps, b: TopicProps) => view[b.id].lastActive.localeCompare(view[a.id].lastActive);
  for (const subject of new Set(topics.map((t) => t.subject))) {
    const own = topics.filter((t) => t.subject === subject);
    const current = own.filter((t) => view[t.id].current);
    const tiles = current.length
      ? current
      : own
          .filter((t) => t.status === 'active')
          .sort(latestFirst)
          .slice(0, RESTING_TILES);
    for (const t of tiles) view[t.id].tile = true;
  }
}

const bandOf = (rate: number | null) => (rate === null ? null : resultBand(rate));

// Why weakest first: the kid sees at once what needs practice; parts not practised yet come last.
const NOT_PRACTISED = 2;
const weakestFirst = (a: TopicPart, b: TopicPart) =>
  (a.rate ?? NOT_PRACTISED) - (b.rate ?? NOT_PRACTISED) || b.count - a.count;

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetTopicStatsQuery = defineQuery<TopicStatsView>()('GetTopicStats', schema);

export class GetTopicStatsQueryHandler implements RequestHandler<Input, TopicStatsView> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<TopicStatsView> {
    const [book, goalBook, content, activity, learning] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.content.read(kidId),
      topicActivity(this.deps, kidId),
      this.deps.learning.read(kidId),
    ]);
    const all = book.list();
    const today = this.deps.clock.today();
    const { tasks, words } = content;
    const source = { methods: this.deps.methods, topics: all, states: learning.states, today };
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
      const fromPractice = practiceBlocks(sessions, {
        subjectId: t.subject,
        counts: (id) => ids.has(id),
        limit: SHOWN_PRACTICE_BLOCKS,
      });
      const currentBlocks = new Set(subjects.find((s) => s.id === t.subject)?.stumblingBlocks ?? []);
      const fromSheets = sheetBlocks(inbox, { fits: (j) => tid(j.topicId) === t.id, current: currentBlocks });
      const ownGoals = goals.filter(
        (g) => g.status === 'active' && g.subject === t.subject && g.scope.topicIds.some((id) => tid(id) === t.id),
      );
      const lastActive = [last.get(t.id) ?? '', (t.created ?? '').slice(0, 10)].sort().at(-1)!;
      const current =
        t.status === 'active' &&
        (lastActive >= addDays(today, -RECENT_DAYS) || ownGoals.some((g) => !!g.targetDate && g.targetDate >= today));
      const parts = [...new Set(own.map((x) => x.topic))]
        .map((tag): TopicPart => {
          const ofTag = own.filter((x) => x.topic === tag).map((x) => x.id);
          const rate = solveRate(ofTag, record);
          return { tag, count: ofTag.length, rate, band: bandOf(rate) };
        })
        .sort(weakestFirst);
      const rate = solveRate([...ids], record);
      const exam = nextExam(ownGoals, today, (g) => g.kind === 'exam');
      view[t.id] = {
        taskIds: own.map((x) => x.id),
        wordIds: ownWords.map((x) => x.id),
        materialIds: material.filter((m) => tid(m.topicId) === t.id).map((m) => m.id),
        goalIds: ownGoals.map((g) => g.id),
        blocks: { fromPractice, fromSheets },
        lastActive,
        current,
        rate,
        band: bandOf(rate),
        parts,
        state: {
          method: this.deps.methods.ofTopic(t).name,
          ...learningSummary(source, { tasks: own, words: ownWords }),
        },
        ...(exam ? { nextExam: { ...exam, inDays: daysBetween(today, exam.date) } } : {}),
        makingExercises: inbox.some((j) => j.kind === 'exercises' && j.status === 'running' && tid(j.topicId) === t.id),
        tile: false,
      };
    }
    markTiles(liveTopics(all), view);
    return view;
  }
}
