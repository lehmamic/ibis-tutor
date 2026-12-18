import { canonical } from '../topics/Topic.ts';
import type { Note } from './types.ts';

export const DIFFICULTY_WISH_DAYS = 28;

export type DifficultyWish = { wish: 'easier' | 'harder'; level: number };

type TopicLike = { id: string; subject: string; mergedInto?: string };
type Levelled = { id: string; topicId?: string; level?: number };

const wishOf = ({ feedback }: Note): DifficultyWish | undefined => {
  if (feedback?.level === undefined) return undefined;
  if (feedback.reason === 'tooHard') return { wish: 'easier', level: feedback.level };
  return feedback.reason === 'tooEasy' ? { wish: 'harder', level: feedback.level } : undefined;
};

// Why only the newest per topic: what was too hard a week ago may be too easy today.
export function difficultyWishes(
  notes: readonly Note[],
  topics: readonly TopicLike[],
  since: string,
): Map<string, DifficultyWish> {
  const recent = notes
    .filter((n) => n.created.slice(0, 10) >= since)
    .sort((a, b) => a.created.localeCompare(b.created))
    .flatMap((note) => {
      const wish = wishOf(note);
      return wish ? [{ wish, subject: note.subject, topicId: canonical(topics, note.topicId)?.id }] : [];
    });
  const wishes = new Map<string, DifficultyWish>();
  for (const { wish, subject, topicId } of recent)
    for (const t of topics)
      if (!t.mergedInto && (topicId ? t.id === topicId : t.subject === subject)) wishes.set(t.id, wish);
  return wishes;
}

export function unfitItems(
  items: readonly Levelled[],
  topics: readonly TopicLike[],
  wishes: ReadonlyMap<string, DifficultyWish>,
): Set<string> {
  const unfit = items.filter(({ level, topicId }) => {
    const wish = wishes.get(canonical(topics, topicId)?.id ?? '');
    if (!wish || level === undefined) return false;
    return wish.wish === 'easier' ? level >= wish.level : level <= wish.level;
  });
  return new Set(unfit.map((i) => i.id));
}
