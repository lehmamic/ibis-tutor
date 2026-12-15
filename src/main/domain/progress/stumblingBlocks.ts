import type { Session } from '../kids/types.ts';
import { resultBlocks } from '../material/resultBlocks.ts';
import type { Job } from '../material/types.ts';

export const SHOWN_PRACTICE_BLOCKS = 3;

type SheetJob = Pick<Job, 'status' | 'result'>;

type PracticeFilter = {
  subjectId?: string;
  counts?: (itemId: string) => boolean;
  limit?: number;
};

export function practiceBlocks(
  sessions: Session[],
  { subjectId, counts = () => true, limit }: PracticeFilter,
): { tag: string; n: number }[] {
  const count = new Map<string, number>();
  for (const s of sessions) {
    if (subjectId !== undefined && s.subject !== subjectId) continue;
    for (const t of s.tasks || [])
      if (!t.correct && t.tag && counts(t.taskId ?? t.wordId ?? '')) count.set(t.tag, (count.get(t.tag) ?? 0) + 1);
  }
  return [...count]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag, n]) => ({ tag, n }));
}

export const stumblingBlocks = (sessions: Session[], subjectId: string): { tag: string; n: number }[] =>
  practiceBlocks(sessions, { subjectId, limit: SHOWN_PRACTICE_BLOCKS });

export function sheetBlocks<J extends SheetJob>(
  jobs: J[],
  { fits, current }: { fits: (job: J) => boolean; current?: ReadonlySet<string> },
): string[] {
  const given = jobs.filter((j) => j.status === 'approved' && fits(j)).flatMap((j) => resultBlocks(j.result));
  return [...new Set(given)].filter((b) => !current || current.has(b));
}

export function topicBlocks<J extends SheetJob>(input: {
  sessions: Session[];
  jobs: J[];
  fitsJob: (job: J) => boolean;
  countsItem: (itemId: string) => boolean;
  subjectBlocks: readonly string[];
  limit: number;
}): string[] {
  const fromSheets = sheetBlocks(input.jobs, { fits: input.fitsJob, current: new Set(input.subjectBlocks) });
  const fromPractice = practiceBlocks(input.sessions, { counts: input.countsItem }).map((b) => b.tag);
  return [...new Set([...fromSheets, ...fromPractice])].slice(0, input.limit);
}

export const MIN_BLOCK_MISSES = 2;
export const OVERCOME_BOX = 3;

export function overcomeBlocks(
  sessions: readonly Pick<Session, 'tasks'>[],
  boxOf: (itemId: string) => number | undefined,
): string[] {
  const missed = new Map<string, { n: number; items: Set<string> }>();
  for (const s of sessions)
    for (const t of s.tasks || []) {
      const itemId = t.taskId ?? t.wordId;
      if (t.correct || !t.tag || !itemId) continue;
      const block = missed.get(t.tag) ?? { n: 0, items: new Set<string>() };
      block.n++;
      block.items.add(itemId);
      missed.set(t.tag, block);
    }
  return [...missed]
    .filter(([, b]) => b.n >= MIN_BLOCK_MISSES && [...b.items].every((id) => (boxOf(id) ?? 0) >= OVERCOME_BOX))
    .map(([tag]) => tag);
}
