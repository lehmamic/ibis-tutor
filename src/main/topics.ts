// topics.ts – The topics of a subject (topics.json), e.g. "Dezimalzahlen" in Mathe or "Unité 2" in Französisch.
//
// Material, words and exercises belong to one topic (topicId). So a practice, a worksheet or new exercises
// can stay inside one topic, and Ibis does not have to read everything of a subject to find what fits.
// Claude suggests the topic when it reads material (jobs.ts); the topic is made when the material is approved.
// The kid can rename topics, mark them as done, merge two and move material from one topic to another.
//
// Every change runs under the practice lock: approving material rewrites the same files (words, tasks, material).

import { locked, practiceLock, readKidFile, writeKidFile } from "./storage.ts";
import { listWorksheets, newId, writeWorksheet } from "./learning.ts";
import { inbox, saveJob } from "./jobs.ts";
import type { Topic, TopicStatus } from "../shared/types.ts";

// The topic for everything from before topics existed (migration v4) and for material without a topic name.
export const DEFAULT_TOPIC = "Bisheriger Stoff";

export const cleanTopicName = (name: unknown): string => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
const same = (a: string, b: string) => a.localeCompare(b, "de", { sensitivity: "base" }) === 0;
const checkTopicId = (id: unknown): string => {
  if (typeof id !== "string" || !/^[a-z0-9-]{1,60}$/.test(id)) throw new Error("Invalid topic");
  return id;
};

export const readTopics = (kidId: string): Promise<Topic[]> => readKidFile(kidId, "topics.json", []);

// The topic with this name in the subject, or a new one. Callers hold the practice lock.
export async function findOrMakeTopic(kidId: string, subjectId: string, name: string, fromMaterial = false): Promise<Topic> {
  const clean = cleanTopicName(name) || DEFAULT_TOPIC;
  const topics = await readTopics(kidId);
  const found = topics.find((t) => t.subject === subjectId && same(t.name, clean));
  if (found) return found;
  const topic: Topic = { id: newId("tp"), subject: subjectId, name: clean, status: "active", created: new Date().toISOString(), ...(fromMaterial ? { fromMaterial: true } : {}) };
  await writeKidFile(kidId, "topics.json", [...topics, topic]);
  return topic;
}

// A new topic, made by hand.
export function addTopic(kidId: string, subjectId: string, name: string): Promise<Topic> {
  return locked(practiceLock(kidId), async () => {
    const clean = cleanTopicName(name);
    if (!clean) throw new Error("Gib dem Thema einen Namen.");
    const subjects = await readKidFile(kidId, "subjects.json", []);
    if (!subjects.some((s) => s.id === subjectId)) throw new Error("Unknown subject");
    if ((await readTopics(kidId)).some((t) => t.subject === subjectId && same(t.name, clean))) throw new Error(`Das Thema «${clean}» gibt es schon.`);
    return findOrMakeTopic(kidId, subjectId, clean);
  });
}

// Rename a topic, or mark it as done (only for repeating) or active again.
export function updateTopic(kidId: string, topicId: string, change: { name?: string; status?: TopicStatus }): Promise<Topic> {
  return locked(practiceLock(kidId), async () => {
    const topics = await readTopics(kidId);
    const topic = topics.find((t) => t.id === checkTopicId(topicId));
    if (!topic) throw new Error("Unknown topic");
    if (change.name !== undefined) {
      const clean = cleanTopicName(change.name);
      if (!clean) throw new Error("Gib dem Thema einen Namen.");
      if (topics.some((t) => t !== topic && t.subject === topic.subject && same(t.name, clean))) throw new Error(`Das Thema «${clean}» gibt es schon.`);
      topic.name = clean;
    }
    if (change.status !== undefined) {
      if (change.status !== "active" && change.status !== "done") throw new Error("Unknown status");
      topic.status = change.status;
    }
    delete topic.fromMaterial; // the kid decided about it now
    await writeKidFile(kidId, "topics.json", topics);
    return topic;
  });
}

// Merge a topic into another one of the same subject: its material, words, exercises and sheets move along.
export function mergeTopic(kidId: string, topicId: string, intoId: string): Promise<void> {
  return locked(practiceLock(kidId), async () => {
    const topics = await readTopics(kidId);
    const from = topics.find((t) => t.id === checkTopicId(topicId));
    const into = topics.find((t) => t.id === checkTopicId(intoId));
    if (!from || !into) throw new Error("Unknown topic");
    if (from === into) throw new Error("Ein Thema kann nicht in sich selbst aufgehen.");
    if (from.subject !== into.subject) throw new Error("Nur Themen im gleichen Fach lassen sich zusammenführen.");
    await retag(kidId, (x) => x.topicId === from.id, into.id);
    await writeKidFile(kidId, "topics.json", topics.filter((t) => t !== from));
  });
}

// Move one material (and its words and exercises) to another topic of the same subject.
export function moveMaterial(kidId: string, materialId: string, topicId: string): Promise<void> {
  return locked(practiceLock(kidId), async () => {
    const list = await readKidFile(kidId, "material.json", []);
    const entry = list.find((e) => e.id === materialId);
    if (!entry) throw new Error("Unknown material");
    const topic = (await readTopics(kidId)).find((t) => t.id === checkTopicId(topicId));
    if (!topic) throw new Error("Unknown topic");
    if (entry.subject !== topic.subject) throw new Error("Das Thema gehört zu einem anderen Fach.");
    if (entry.status === "running") throw new Error("Ibis liest dieses Material noch. Versuch es gleich nochmals.");
    await retag(kidId, (x) => x.materialId === materialId || x.id === materialId || x.jobId === entry.jobId, topic.id);
  });
}

// Sets the topic of everything that matches: material, words, tasks, inbox jobs and worksheets.
async function retag(kidId: string, match: (x: { id?: string; topicId?: string; materialId?: string; jobId?: string }) => boolean, topicId: string): Promise<void> {
  const material = await readKidFile(kidId, "material.json", []);
  const ids = new Set(material.filter((e) => match(e)).map((e) => e.id)); // material that moves, for the words and tasks made from it
  const moves = (x: { id?: string; topicId?: string; materialId?: string }) => match(x) || (!!x.materialId && ids.has(x.materialId));
  let changed = false;
  for (const e of material) if (match(e)) { e.topicId = topicId; changed = true; }
  if (changed) await writeKidFile(kidId, "material.json", material);
  const words = await readKidFile(kidId, "words.json", []);
  if (words.some((w) => moves({ topicId: w.topicId, materialId: w.materialId }))) {
    for (const w of words) if (moves({ topicId: w.topicId, materialId: w.materialId })) w.topicId = topicId;
    await writeKidFile(kidId, "words.json", words);
  }
  const tasks = await readKidFile(kidId, "tasks.json", []);
  if (tasks.some((t) => moves({ topicId: t.topicId, materialId: t.materialId }))) {
    for (const t of tasks) if (moves({ topicId: t.topicId, materialId: t.materialId })) t.topicId = topicId;
    await writeKidFile(kidId, "tasks.json", tasks);
  }
  for (const job of await inbox(kidId)) {
    if (!moves({ topicId: job.topicId, materialId: job.materialId }) && !(job.materialId && ids.has(job.materialId))) continue;
    job.topicId = topicId;
    delete job.suggestedTopic;
    await saveJob(kidId, job);
  }
  for (const sheet of await listWorksheets(kidId)) {
    if (sheet.topicId && moves({ topicId: sheet.topicId })) { sheet.topicId = topicId; await writeWorksheet(kidId, sheet); }
  }
}
