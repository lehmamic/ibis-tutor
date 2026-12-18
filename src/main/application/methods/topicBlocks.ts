import { isMathSubject } from '../../domain/content/mathContent.ts';
import type { Session } from '../../domain/kids/types.ts';
import { resultBlocks } from '../../domain/material/resultBlocks.ts';
import type { Job } from '../../domain/material/types.ts';
import { itemIdOf } from '../../domain/methods/itemGroups.ts';
import {
  answerLabel,
  baseItemId,
  type BlockAnswer,
  type BlockHistory,
  type SheetSeed,
  topicStumblingBlocks,
} from '../../domain/methods/stumblingBlocks.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';

// Why 200 and not all: practically every answer of a topic, and a huge folder still cannot slow every round.
export const BLOCK_HISTORY_SESSIONS = 200;

type Item = { id: string; topicId?: string };

export type BlockJob = Pick<Job, 'status' | 'topicId' | 'result' | 'created'>;

export type BlockInput = {
  topics: readonly TopicProps[];
  content: { tasks: readonly Item[]; words: readonly Item[] };
  subjects: readonly { id: string; name: string }[];
  sessions: readonly BlockSession[];
  jobs: readonly BlockJob[];
};

export type BlockSession = Pick<Session, 'date' | 'subject' | 'tasks'>;

export type TopicBlocks = ReadonlyMap<string, BlockHistory>;

export type BlockDeps = { sessions: Pick<ISessionRepository, 'recent'>; jobs: Pick<IJobRepository, 'readAll'> };

export const readableSessions = <T extends Pick<Session, 'date' | 'tasks'>>(sessions: readonly T[]): T[] =>
  sessions.filter((s) => typeof s?.date === 'string' && Array.isArray(s.tasks));

const pushTo = <T>(map: Map<string, T[]>, key: string, value: T) => map.set(key, [...(map.get(key) ?? []), value]);

export function answersByTopic(input: Omit<BlockInput, 'jobs'>): Map<string, BlockAnswer[]> {
  const { topics, content, subjects } = input;
  const topicOf = new Map<string, string>();
  for (const x of [...content.tasks, ...content.words]) {
    const topicId = canonical(topics, x.topicId)?.id;
    if (topicId) topicOf.set(x.id, topicId);
  }
  const isMath = (subjectId: string) => isMathSubject(subjects.find((s) => s.id === subjectId) ?? { id: subjectId });
  const nameOf = new Map(topics.map((t) => [t.id, t.name]));
  const answers = new Map<string, BlockAnswer[]>();
  for (const s of readableSessions(input.sessions).sort((a, b) => a.date.localeCompare(b.date)))
    for (const t of s.tasks) {
      const id = itemIdOf(t);
      const itemId = id && baseItemId(id);
      const topicId = itemId && topicOf.get(t.wordId ?? itemId);
      if (!itemId || !topicId) continue;
      const label = answerLabel(t, isMath(s.subject), nameOf.get(topicId));
      pushTo(answers, topicId, { itemId, correct: t.correct, date: s.date, ...(label ? { label } : {}) });
    }
  return answers;
}

export function sheetSeeds(topics: readonly TopicProps[], jobs: readonly BlockJob[]): Map<string, SheetSeed[]> {
  const seeds = new Map<string, SheetSeed[]>();
  for (const job of jobs) {
    const topicId = job.status === 'approved' ? canonical(topics, job.topicId)?.id : undefined;
    if (topicId) for (const label of resultBlocks(job.result)) pushTo(seeds, topicId, { label, since: job.created });
  }
  return seeds;
}

export function topicBlocks(input: BlockInput): TopicBlocks {
  const answers = answersByTopic(input);
  const seeds = sheetSeeds(input.topics, input.jobs);
  const ids = new Set([...answers.keys(), ...seeds.keys()]);
  return new Map([...ids].map((id) => [id, topicStumblingBlocks(answers.get(id) ?? [], seeds.get(id) ?? [])]));
}

export async function loadTopicBlocks(
  deps: BlockDeps,
  kidId: string,
  input: Omit<BlockInput, 'sessions' | 'jobs'>,
): Promise<TopicBlocks> {
  const [sessions, jobs] = await Promise.all([
    deps.sessions.recent(kidId, BLOCK_HISTORY_SESSIONS),
    deps.jobs.readAll(kidId),
  ]);
  return topicBlocks({ ...input, sessions, jobs });
}

export type ListedBlock = { topicId: string; topic: string; label: string; stuck: boolean };

export const subjectBlocks = (blocks: TopicBlocks, topics: readonly TopicProps[], subjectId: string): ListedBlock[] =>
  topics
    .filter((t) => t.subject === subjectId && !t.mergedInto)
    .flatMap((t) =>
      (blocks.get(t.id)?.active ?? []).map((b) => ({ topicId: t.id, topic: t.name, label: b.label, stuck: b.stuck })),
    );
