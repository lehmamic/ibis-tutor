import type { SessionTask } from '../kids/types.ts';
import { UNSPECIFIC_TAG } from '../practice/checkAnswer.ts';
import { isFormTag } from '../practice/formKinds.ts';
import { labelText } from '../practice/mathLabels.ts';

export const MIN_MISTAKES = 3;
export const MIN_DAYS = 2;
export const CLEAR_STREAK = 5;
export const STUCK_AFTER = 3;

export type BlockAnswer = { itemId: string; correct: boolean; date: string; label?: string };

export type SheetSeed = { label: string; since: string };

export type BlockSource = 'practice' | 'sheet';

export type StumblingBlock = {
  label: string;
  source: BlockSource;
  n: number;
  days: number;
  since: string;
  stuck: boolean;
  itemIds: string[];
};

export type ClearedBlock = { label: string; source: BlockSource; since: string; evidence: BlockAnswer[] };

export type BlockHistory = { active: StumblingBlock[]; cleared: ClearedBlock[] };

export const baseItemId = (id: string): string => id.replace(/~[vw]\d+$/, '');

const dayOf = (date: string): string => date.slice(0, 10);

const isFallbackTag = (tag: string, topicNames: readonly string[]): boolean =>
  tag === UNSPECIFIC_TAG || topicNames.includes(tag);

export function answerLabel(
  task: Pick<SessionTask, 'correct' | 'tag' | 'diagnosis'> & { topic?: string },
  math: boolean,
  topicName?: string,
): string | undefined {
  if (task.correct) return undefined;
  if (math) return task.diagnosis ? labelText(task.diagnosis.label) : undefined;
  const topicNames = [task.topic, topicName].filter((n): n is string => !!n);
  return task.tag && !isFormTag(task.tag) && !isFallbackTag(task.tag, topicNames) ? task.tag : undefined;
}

type Event = { date: string; answer?: BlockAnswer; seed?: true };

type Open = { source: BlockSource; since: string; mistakes: string[]; laterWrong: number; streak: BlockAnswer[] };

function historyOf(label: string, answers: readonly BlockAnswer[], seeds: readonly SheetSeed[]): BlockHistory {
  const items = new Set(answers.filter((a) => a.label === label).map((a) => a.itemId));
  const matches = (a: BlockAnswer) => items.has(a.itemId);
  const events: Event[] = [
    ...seeds.filter((s) => s.label === label).map((s): Event => ({ date: dayOf(s.since), seed: true })),
    ...answers.map((answer): Event => ({ date: answer.date, answer })),
  ];
  const ordered = events
    .map((e, i) => ({ e, i }))
    .sort(
      (a, b) => dayOf(a.e.date).localeCompare(dayOf(b.e.date)) || Number(!a.e.seed) - Number(!b.e.seed) || a.i - b.i,
    )
    .map(({ e }) => e);
  const cleared: ClearedBlock[] = [];
  let pending: string[] = [];
  let open: Open | null = null;
  for (const { date, answer, seed } of ordered) {
    const day = dayOf(date);
    if (seed) {
      open ??= { source: 'sheet', since: day, mistakes: [], laterWrong: 0, streak: [] };
      continue;
    }
    if (!answer) continue;
    const labelled = answer.label === label;
    if (!open) {
      if (!labelled) continue;
      pending.push(day);
      if (pending.length >= MIN_MISTAKES && new Set(pending).size >= MIN_DAYS)
        open = { source: 'practice', since: day, mistakes: pending, laterWrong: 0, streak: [] };
      continue;
    }
    if (!matches(answer)) continue;
    if (labelled) open.mistakes.push(day);
    if (answer.correct) open.streak.push(answer);
    else {
      open.streak = [];
      if (day > open.since) open.laterWrong++;
    }
    if (open.streak.length >= CLEAR_STREAK) {
      cleared.push({ label, source: open.source, since: open.since, evidence: open.streak });
      open = null;
      pending = [];
    }
  }
  const active: StumblingBlock[] = open
    ? [
        {
          label,
          source: open.source,
          n: open.mistakes.length,
          days: new Set(open.mistakes).size,
          since: open.since,
          stuck: open.laterWrong >= STUCK_AFTER,
          itemIds: [...items],
        },
      ]
    : [];
  return { active, cleared };
}

// Why answers in the order they were given: the rule looks at when a mistake came and what followed it.
export function topicStumblingBlocks(answers: readonly BlockAnswer[], seeds: readonly SheetSeed[] = []): BlockHistory {
  const labels = [...new Set([...answers.flatMap((a) => a.label ?? []), ...seeds.map((s) => s.label)])];
  const histories = labels.map((label) => historyOf(label, answers, seeds));
  return {
    active: histories.flatMap((h) => h.active).sort((a, b) => b.n - a.n || a.since.localeCompare(b.since)),
    cleared: histories.flatMap((h) => h.cleared),
  };
}
