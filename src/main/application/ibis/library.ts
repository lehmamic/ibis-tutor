import { daysBetween } from '../../../shared/contracts/dates.ts';
import type { QuestionPart } from '../../domain/content/types.ts';
import type { Session } from '../../domain/kids/types.ts';
import { dueWords } from '../../domain/progress/flashcards.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { PracticeContent, PracticeSubject } from '../abstractions/IPracticeRecord.ts';

export type TaskFilter = { topic?: string; level?: number; limit?: number };

export type ListedTask = {
  id: string;
  topicId?: string;
  topic: string;
  level: number;
  kind: string;
  question: string;
  hasPicture: boolean;
  right?: number;
  wrong?: number;
};

export type TaskList = { subjectLevel: number; topics: string[]; tasks: ListedTask[]; total: number };

export type DueWord = { id: string; german: string; box: number | null; last: string | null };

const MAX_TASKS = 60;
const DEFAULT_TASKS = 30;
const MAX_WORDS = 30;

export const plainText = (q: QuestionPart[]): string => q.map((p) => (typeof p === 'string' ? p : p.big)).join('');

function topicFilter(topics: readonly TopicProps[], topicIds?: string[]): (x: { topicId?: string }) => boolean {
  if (!topicIds?.length) return () => true;
  const ids = new Set(topicIds.map((id) => canonical(topics, id)?.id));
  return (x) => {
    const t = canonical(topics, x.topicId);
    return !!t && ids.has(t.id);
  };
}

function answerRecord(sessions: readonly Session[]): Record<string, { right: number; wrong: number }> {
  const record: Record<string, { right: number; wrong: number }> = {};
  for (const s of sessions)
    for (const t of s.tasks)
      if (t.taskId) {
        const r = (record[t.taskId] ??= { right: 0, wrong: 0 });
        if (t.correct) r.right++;
        else r.wrong++;
      }
  return record;
}

export function findSubject(content: PracticeContent, subjectId: string): PracticeSubject {
  const subject = content.subjects.find((x) => x.id === subjectId);
  if (!subject) throw new Error('Unknown subject: ' + subjectId);
  return subject;
}

export function listTasks(
  content: PracticeContent,
  sessions: readonly Session[],
  topics: readonly TopicProps[],
  subject: PracticeSubject,
  filter: TaskFilter,
  topicIds?: string[],
): TaskList {
  const record = answerRecord(sessions);
  const inTopic = topicFilter(topics, topicIds);
  const own = content.tasks.filter((t) => t.subject === subject.id && inTopic(t));
  const list = own.filter(
    (t) => (!filter.topic || t.topic === filter.topic) && (!filter.level || t.level === filter.level),
  );
  return {
    subjectLevel: subject.level,
    topics: [...new Set(own.map((t) => t.topic))],
    tasks: list.slice(0, Math.min(MAX_TASKS, filter.limit || DEFAULT_TASKS)).map((t) => ({
      id: t.id,
      ...(t.topicId ? { topicId: canonical(topics, t.topicId)?.id } : {}),
      topic: t.topic,
      level: t.level,
      kind: t.kind,
      question: plainText(t.question),
      hasPicture: !!t.graphic || !!t.representation,
      ...(t.representation
        ? { figure: { params: t.representation.template.params, values: t.representation.values } }
        : {}),
      ...record[t.id],
    })),
    total: list.length,
  };
}

export function listDueWords(
  content: PracticeContent,
  topics: readonly TopicProps[],
  subjectId: string,
  today: string,
  limit = 10,
  topicIds?: string[],
): DueWord[] {
  const inTopic = topicFilter(topics, topicIds);
  const due = dueWords(
    content.words.filter((w) => w.subject === subjectId && inTopic(w)),
    content.cards,
    today,
    Math.min(MAX_WORDS, limit),
    daysBetween,
  );
  return due.map((w) => ({
    id: w.id,
    german: w.question,
    box: content.cards[w.id]?.box ?? null,
    last: content.cards[w.id]?.last ?? null,
  }));
}
