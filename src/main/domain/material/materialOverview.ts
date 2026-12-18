import type { Task } from '../content/types.ts';
import type { GoalProps } from '../goals/types.ts';
import type { Session, Subject } from '../kids/types.ts';
import { canonical } from '../topics/Topic.ts';
import type { TopicProps } from '../topics/types.ts';
import type { Job, MaterialEntry, MaterialTree } from './types.ts';

export const NO_SUBJECT = 'Ohne Fach';
export const GENERAL_TOPIC = 'Allgemein';
export const NEW_TOPIC = ' (neues Thema)';
export const UNTITLED = 'Material';
const TITLE_FROM_TEXT = 40;

type Tally = Record<string, { right: number; all: number }>;
type TreeEntry = MaterialTree[number]['topics'][number]['entries'][number];

export type MaterialOverviewInput = {
  entries: MaterialEntry[];
  subjects: Pick<Subject, 'id' | 'name'>[];
  goals: Pick<GoalProps, 'id' | 'title'>[];
  tasks: readonly Pick<Task, 'id' | 'materialId'>[];
  sessions: Session[];
  jobs: Pick<Job, 'id' | 'title' | 'suggestedTopic'>[];
  topics: TopicProps[];
  fileName: (file: string) => string;
};

function tallyTasks(sessions: Session[]): Tally {
  const tally: Tally = {};
  for (const s of sessions)
    for (const t of s.tasks)
      if (t.taskId) {
        const r = (tally[t.taskId] ??= { right: 0, all: 0 });
        r.all++;
        if (t.correct) r.right++;
      }
  return tally;
}

function solveRate(entry: MaterialEntry, tasks: MaterialOverviewInput['tasks'], tally: Tally): number | null {
  const done = tasks
    .filter((t) => t.materialId === entry.id)
    .map((t) => tally[t.id])
    .filter(Boolean);
  const all = done.reduce((n, r) => n + r.all, 0);
  return all ? done.reduce((n, r) => n + r.right, 0) / all : null;
}

function topicName(entry: MaterialEntry, input: MaterialOverviewInput): string {
  const suggested = input.jobs.find((j) => j.id === entry.jobId)?.suggestedTopic;
  return canonical(input.topics, entry.topicId)?.name || (suggested ? suggested + NEW_TOPIC : GENERAL_TOPIC);
}

function title(entry: MaterialEntry, input: MaterialOverviewInput): string {
  return (
    input.jobs.find((j) => j.id === entry.jobId)?.title ??
    (entry.text?.slice(0, TITLE_FROM_TEXT) || (entry.files[0] && input.fileName(entry.files[0])) || UNTITLED)
  );
}

export function materialOverview(input: MaterialOverviewInput): MaterialTree {
  const tally = tallyTasks(input.sessions);
  const bySubject = new Map<string, Map<string, TreeEntry[]>>();
  for (const e of input.entries.slice().sort((a, b) => b.created.localeCompare(a.created))) {
    const subject = input.subjects.find((s) => s.id === e.subject)?.name ?? NO_SUBJECT;
    const topic = topicName(e, input);
    const goal = input.goals.find((g) => g.id === e.goalId)?.title;
    const item: TreeEntry = {
      id: e.id,
      source: e.source,
      title: title(e, input),
      created: e.created,
      status: e.status,
      words: e.words,
      tasks: e.tasks,
      topics: e.topics,
      ...(goal !== undefined ? { goal } : {}),
      solveRate: solveRate(e, input.tasks, tally),
      ...(e.homework ? { homework: e.homework } : {}),
    };
    const topics = bySubject.get(subject) ?? new Map<string, TreeEntry[]>();
    topics.set(topic, [...(topics.get(topic) ?? []), item]);
    bySubject.set(subject, topics);
  }
  return [...bySubject.entries()].map(([subject, topics]) => ({
    subject,
    topics: [...topics.entries()].map(([topic, entries]) => ({ topic, entries })),
  }));
}
