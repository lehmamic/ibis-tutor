// topics.ts – The topics for the code that is not moved into the layers yet (jobs.ts, material.ts, ibis/).
//
// The rules live in domain/topics (TopicBook) and the use cases of the window in application/topics (ADR-002).
// These helpers only load the book, let it decide and save it, for callers that hold the content lock
// (storage.practiceLock) already: they never send a command (the locks are not re-entrant).
import { locked, planLock, readKidFile, writeKidFile } from "./storage.ts";
import { liveScope } from "../shared/topics.ts";
import type { Topic } from "../shared/types.ts";
import { GoalBook, type GoalFiles } from "./domain/goals/GoalBook.ts";
import { TopicBook } from "./domain/topics/TopicBook.ts";
import type { TopicEvent, TopicMerged } from "./domain/topics/events.ts";
import { DEFAULT_TOPIC, TOPIC_GONE, cleanName } from "./domain/topics/Topic.ts";
import { leaveTopic } from "./application/topics/leaveTopic.ts";
import { moveMaterial } from "./application/topics/moveMaterial.ts";
import { FileTopicContent } from "./infrastructure/content/FileTopicContent.ts";
import { idGenerator, systemClock } from "./infrastructure/system/SystemClock.ts";

export { DEFAULT_TOPIC };
export const GONE = TOPIC_GONE;
export const cleanTopicName = cleanName;

let content: FileTopicContent | undefined;
const files = () => (content ??= new FileTopicContent());

// All topics, merged ones included (readKidFile leaves out broken entries, see shared/normalize.ts).
export const readTopics = (kidId: string): Promise<Topic[]> => readKidFile(kidId, "topics.json", []);

// The live topic an id stands for (following merges).
export const findTopic = async (kidId: string, id: string | undefined): Promise<Topic | undefined> => {
  const topic = TopicBook.restore(kidId, await readTopics(kidId)).canonical(id);
  return topic && { ...topic.state };
};

// Loads the book, lets work change it and saves topics.json when it changed. The events are not written: the
// callers tell Ibis about the material in their own words.
async function changeTopics<T>(kidId: string, work: (book: TopicBook) => Promise<T> | T): Promise<T> {
  const before = await readTopics(kidId);
  const saved = JSON.stringify(before);
  const book = TopicBook.restore(kidId, before);
  const result = await work(book);
  const now = book.toFiles().topics;
  if (JSON.stringify(now) !== saved) await writeKidFile(kidId, "topics.json", now);
  return result;
}

// The same with the goals and the plan (the plan lock, after the content lock the caller holds): goals and steps
// follow a TopicMerged as in the command (GoalsFollowTopicMerge). Topics are saved first.
function changeTopicsAndGoals(kidId: string, work: (book: TopicBook, goals: () => Promise<GoalBook>) => Promise<unknown>): Promise<void> {
  return locked(planLock(kidId), async () => {
    let goalBook: { book: GoalBook; saved: string } | undefined;
    const goals = async () => {
      if (!goalBook) {
        const [goals, plan, appointments] = await Promise.all([readKidFile(kidId, "goals.json", []), readKidFile(kidId, "plan.json", []), readKidFile(kidId, "appointments.json", [])]);
        const files: GoalFiles = { goals, plan, appointments };
        goalBook = { saved: JSON.stringify(files), book: GoalBook.restore(kidId, files) };
      }
      return goalBook.book;
    };
    let merged: TopicMerged[] = [];
    await changeTopics(kidId, async (book) => {
      await work(book, goals);
      merged = (book.takeEvents() as TopicEvent[]).filter((e): e is TopicMerged => e.type === "TopicMerged");
    });
    for (const e of merged) (await goals()).followTopicMerge(e.fromId, e.intoId);
    if (!goalBook) return;
    const now = goalBook.book.toFiles();
    const before = JSON.parse(goalBook.saved) as GoalFiles;
    if (JSON.stringify(now.goals) !== JSON.stringify(before.goals)) await writeKidFile(kidId, "goals.json", now.goals);
    if (JSON.stringify(now.plan) !== JSON.stringify(before.plan)) await writeKidFile(kidId, "plan.json", now.plan);
  });
}

// The live topic with this name in the subject for material, or a new one Ibis made (TopicBook.findOrAdd).
// Callers hold the practice lock.
export function findOrMakeTopic(kidId: string, subjectId: string, name: string): Promise<Topic> {
  return changeTopics(kidId, (book) => ({ ...book.findOrAdd(subjectId, name, "material", { id: idGenerator.newId("tp"), created: systemClock.now() }).state }));
}

// New material for a closed topic: it is current again. Callers hold the practice lock.
export function reopen(kidId: string, topicId: string): Promise<void> {
  return changeTopics(kidId, (book) => book.reopen(topicId));
}

// Move one material to another topic of the same subject (application/topics/moveMaterial.ts), for callers that
// hold the content lock (material.ts, correcting the topic).
export function moveMaterialNow(kidId: string, materialId: string, topicId: string): Promise<void> {
  return changeTopicsAndGoals(kidId, (book, goals) => moveMaterial(files(), book, goals, materialId, topicId));
}

// The topic a material left may go away now (TopicBook.leave). Callers hold the practice lock (content).
export function dropIfEmpty(kidId: string, topicId: string | undefined, movedTo?: string): Promise<void> {
  return changeTopicsAndGoals(kidId, (book, goals) => leaveTopic(files(), book, goals, topicId, movedTo));
}

// What a practice covered, in words for Ibis: its goal and topics by name ("" is the whole subject). The one way
// every message names a practice (the start, the end, the last sessions, a practice done alone), so Ibis never
// gets a bare id or a scope that differs from what was practised.
export function scopeText(topics: Topic[], goals: { id: string; title: string }[], p: { goalId?: string; topicId?: string; topicIds?: string[] }): string {
  const ids = liveScope(topics, p.topicIds ?? (p.topicId ? [p.topicId] : []));
  const goal = p.goalId ? goals.find((g) => g.id === p.goalId) : undefined;
  return [goal && `goal "${goal.title}"`, ids.length && `topics ${ids.map((id) => `"${topics.find((t) => t.id === id)?.name}"`).join(", ")}`].filter(Boolean).join(", ");
}
