import { addDays } from '../../../shared/contracts/dates.ts';
import type { GoalProps } from '../../domain/goals/types.ts';
import type { Session } from '../../domain/kids/types.ts';
import { liveTopics } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';

// Why 21: a kid gets a new topic about every two weeks, so a topic nobody touched for three weeks is not
// current any more.
export const RECENT_DAYS = 21;

type Item = { id: string; topicId?: string };

export type ActivityFacts = {
  topics: readonly TopicProps[];
  items: readonly Item[];
  sessions: readonly Session[];
  material: readonly { topicId?: string; created: string }[];
  goals: readonly Readonly<GoalProps>[];
  today: string;
};

export type TopicLife = { lastActive: string; current: boolean; goals: Readonly<GoalProps>[] };

export function topicLives({ topics, items, sessions, material, goals, today }: ActivityFacts): Map<string, TopicLife> {
  const tid = (id?: string) => canonical(topics, id)?.id;
  const topicOf = new Map(items.filter((x) => x.topicId).map((x) => [x.id, tid(x.topicId)]));
  const last = new Map<string, string>();
  const touch = (id: string | undefined, day: string) => {
    if (id && day > (last.get(id) ?? '')) last.set(id, day);
  };
  for (const m of material) touch(tid(m.topicId), m.created.slice(0, 10));
  for (const s of sessions)
    for (const x of s.tasks) touch(topicOf.get(x.taskId ?? x.wordId ?? ''), s.date.slice(0, 10));
  const lives = new Map<string, TopicLife>();
  for (const t of liveTopics(topics)) {
    const own = goals.filter(
      (g) => g.status === 'active' && g.subject === t.subject && g.scope.topicIds.some((id) => tid(id) === t.id),
    );
    const lastActive = [last.get(t.id) ?? '', (t.created ?? '').slice(0, 10)].sort().at(-1)!;
    const current =
      t.status === 'active' &&
      (lastActive >= addDays(today, -RECENT_DAYS) || own.some((g) => !!g.targetDate && g.targetDate >= today));
    lives.set(t.id, { lastActive, current, goals: own });
  }
  return lives;
}

export const currentTopicIds = (
  lives: ReadonlyMap<string, TopicLife>,
  topics: readonly TopicProps[],
  subject: string,
) =>
  liveTopics(topics)
    .filter((t) => t.subject === subject && lives.get(t.id)?.current)
    .sort((a, b) => lives.get(b.id)!.lastActive.localeCompare(lives.get(a.id)!.lastActive))
    .map((t) => t.id);
