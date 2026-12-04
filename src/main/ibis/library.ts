// library.ts – What there is to practise: approved tasks and due flashcard words of a subject.
// Used by both kinds of conversations (talk and practice).

import * as storage from "../storage.ts";
import { daysBetween, today } from "../../shared/dates.ts";
import { dueWords } from "../../shared/progress.ts";
import type { QuestionPart, Subject } from "../../shared/types.ts";
import { readTopics } from "../topics.ts";
import { canonicalTopic } from "../../shared/topics.ts";

// Does an item belong to one of the topics (none given: everything)? A merged topic counts as the one it went into.
async function topicFilter(kidId: string, topicIds?: string[]): Promise<(x: { topicId?: string }) => boolean> {
  if (!topicIds?.length) return () => true;
  const topics = await readTopics(kidId);
  const ids = new Set(topicIds.map((id) => canonicalTopic(topics, id)?.id));
  return (x) => { const t = canonicalTopic(topics, x.topicId); return !!t && ids.has(t.id); };
}

// A topic id Ibis gives (list_tasks): a live topic of the subject (a merged id leads on), else an error that says
// what to use instead. An unknown id would filter out everything, and Ibis would think the topic has no tasks.
export async function checkTopicFor(kidId: string, subject: Subject, topicId: string): Promise<string> {
  const topic = canonicalTopic(await readTopics(kidId), topicId);
  if (!topic || topic.subject !== subject.id) throw new Error(`Unknown topic ${topicId} for subject ${subject.id}. Use a topic id of this subject from get_overview, or leave topicId out.`);
  return topic.id;
}

const plain = (q: QuestionPart[]) => q.map((p) => (typeof p === "string" ? p : p.big)).join("");

// Approved tasks, with how often each was answered right or wrong in the last sessions.
// topicIds: only the tasks of these topics (topics.json), e.g. a practice started on a topic page or for a step.
export async function listTasks(kidId: string, subject: Subject, filter: { topic?: string; level?: number; limit?: number }, topicIds?: string[]): Promise<object> {
  const [tasks, sessions] = await Promise.all([storage.readKidFile(kidId, "tasks.json", []), storage.recentSessions(kidId, 30)]);
  const record: Record<string, { right: number; wrong: number }> = {};
  for (const s of sessions) for (const t of s.tasks) if (t.taskId) {
    const r = (record[t.taskId] ??= { right: 0, wrong: 0 });
    if (t.correct) r.right++; else r.wrong++;
  }
  const inTopic = await topicFilter(kidId, topicIds);
  const topics = await readTopics(kidId);
  const own = tasks.filter((t) => t.subject === subject.id && inTopic(t));
  const list = own.filter((t) => (!filter.topic || t.topic === filter.topic) && (!filter.level || t.level === filter.level));
  return {
    subjectLevel: subject.level,
    topics: [...new Set(own.map((t) => t.topic))],
    tasks: list.slice(0, Math.min(60, filter.limit || 30)).map((t) => ({
      id: t.id, ...(t.topicId ? { topicId: canonicalTopic(topics, t.topicId)?.id } : {}), topic: t.topic, level: t.level, kind: t.kind, question: plain(t.question), hasPicture: !!t.graphic, ...record[t.id],
    })),
    total: list.length,
  };
}

export async function listDueWords(kidId: string, subjectId: string, limit = 10, topicIds?: string[]): Promise<object> {
  const [words, cards] = await Promise.all([storage.readKidFile(kidId, "words.json", []), storage.readKidFile(kidId, "flashcards.json", {})]);
  const inTopic = await topicFilter(kidId, topicIds);
  const due = dueWords(words.filter((w) => w.subject === subjectId && inTopic(w)), cards, today(), Math.min(30, limit), daysBetween);
  return due.map((w) => ({ id: w.id, german: w.question, box: cards[w.id]?.box ?? null, last: cards[w.id]?.last ?? null }));
}

export async function findSubject(kidId: string, subjectId: string): Promise<Subject> {
  const s = (await storage.readKidFile(kidId, "subjects.json", [])).find((x) => x.id === subjectId);
  if (!s) throw new Error("Unknown subject: " + subjectId);
  return s;
}
