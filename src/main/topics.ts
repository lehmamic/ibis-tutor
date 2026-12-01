// topics.ts – The topics of a subject (topics.json), e.g. "Dezimalzahlen" in Mathe or "Unité 2" in Französisch.
//
// Material, words and exercises belong to one topic (topicId). So a practice, a worksheet or new exercises
// can stay inside one topic, and Ibis does not have to read everything of a subject to find what fits.
// Claude suggests the topic when it reads material (jobs.ts); the topic is made when the material is approved.
// The kid can rename topics, mark them as done, merge two and move material from one topic to another.
//
// Every change runs under the practice lock: approving material rewrites the same files (words, tasks, material).

import path from "node:path";
import { kidFolder, locked, practiceLock, readJson, readKidFile, writeKidFile } from "./storage.ts";
import { lockMaterial } from "./material.ts";
import { listWorksheets, newId, writeWorksheet } from "./learning.ts";
import { inbox, saveJob } from "./jobs.ts";
import type { Topic, TopicStatus } from "../shared/types.ts";

// The topic for everything from before topics existed (migration v5) and for material without a topic name.
export const DEFAULT_TOPIC = "Bisheriger Stoff";

export const cleanTopicName = (name: unknown): string => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
const same = (a: string, b: string) => a.localeCompare(b, "de", { sensitivity: "base" }) === 0;
const checkTopicId = (id: unknown): string => {
  if (typeof id !== "string" || !/^[a-z0-9-]{1,60}$/.test(id)) throw new Error("Invalid topic");
  return id;
};

// Broken entries (e.g. after a hand edit) are left out instead of crashing a page.
export const readTopics = async (kidId: string): Promise<Topic[]> => {
  const list: unknown = await readKidFile(kidId, "topics.json", []);
  return Array.isArray(list) ? list.filter((t): t is Topic => !!t && typeof t.id === "string" && typeof t.subject === "string" && typeof t.name === "string")
    .map((t) => ({ ...t, status: t.status === "done" ? "done" : "active", created: typeof t.created === "string" ? t.created : "" })) : [];
};

// The topic with this name in the subject, or a new one. Callers hold the practice lock.
export async function findOrMakeTopic(kidId: string, subjectId: string, name: string, fromMaterial = false): Promise<Topic> {
  const clean = cleanTopicName(name) || DEFAULT_TOPIC;
  const topics = await readTopics(kidId);
  const found = topics.find((t) => t.subject === subjectId && same(t.name, clean));
  if (found && fromMaterial && found.status === "done") { // new material for a closed topic: it is current again
    found.status = "active";
    await writeKidFile(kidId, "topics.json", topics);
  }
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
    await notInUse(kidId, from);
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
    // An open practice on either topic would lose (or suddenly get) tasks it already listed.
    await noPracticeOn(kidId, [entry.topicId, topic.id]);
    // Older words and tasks know their material only by the job's title (like addToPractice), but only
    // when no other material of the subject has the same title.
    const jobs = await inbox(kidId);
    const title = jobs.find((j) => j.id === entry.jobId)?.title;
    const unique = !!title && jobs.filter((j) => j.title === title && j.subjectId === entry.subject).length === 1;
    const older = (x: Item) => unique && !x.materialId && x.source === title && x.subject === entry.subject;
    await retag(kidId, (x) => x.materialId === materialId || x.id === materialId || x.jobId === entry.jobId || older(x), topic.id);
  });
}

// A topic that a running job or an open practice uses cannot be merged away: they would keep its old id.
// A job that reads material only knows its topic at the end, so any running job of the subject (or of
// a subject not found yet) counts.
async function notInUse(kidId: string, topic: Topic): Promise<void> {
  const busy = (await inbox(kidId)).some((j) => j.status === "running" && j.kind !== "worksheet-check" && (j.topicId === topic.id || !j.subjectId || j.subjectId === topic.subject));
  if (busy) throw new Error("Ibis arbeitet gerade an Material oder Übungen in diesem Fach. Versuch es nochmals, wenn es fertig ist.");
  await noPracticeOn(kidId, [topic.id]);
}

// An open practice saves itself in tutor/current.json until it ends (also «Fertig für heute» without Ibis).
export async function noPracticeOn(kidId: string, topicIds: (string | undefined)[]): Promise<void> {
  const practice = await readJson<{ topicId?: string } | null>(path.join(kidFolder(kidId), "tutor", "current.json"), null);
  if (practice?.topicId && topicIds.includes(practice.topicId)) throw new Error("Gerade ist eine Übung zu diesem Thema offen. Beende sie zuerst mit «Fertig für heute».");
}

type Item = { id?: string; topicId?: string; materialId?: string; jobId?: string; source?: string; subject?: string | null };

// Sets the topic of everything that matches: material, words, tasks, inbox jobs and worksheets.
async function retag(kidId: string, match: (x: Item) => boolean, topicId: string): Promise<void> {
  const moved = await lockMaterial(kidId, async () => {
    const material = await readKidFile(kidId, "material.json", []);
    const list = material.filter((e) => match(e));
    for (const e of list) e.topicId = topicId;
    if (list.length) await writeKidFile(kidId, "material.json", material);
    return list;
  });
  const ids = new Set(moved.map((e) => e.id)); // material that moves, for the words and tasks made from it
  const jobIds = new Set(moved.map((e) => e.jobId)); // its jobs too (older ones have no materialId)
  const moves = (x: Item) => match(x) || (!!x.materialId && ids.has(x.materialId));
  const item = (x: { topicId?: string; materialId?: string; source?: string; subject?: string }): Item => ({ topicId: x.topicId, materialId: x.materialId, source: x.source, subject: x.subject });
  const words = await readKidFile(kidId, "words.json", []);
  if (words.some((w) => moves(item(w)))) {
    for (const w of words) if (moves(item(w))) w.topicId = topicId;
    await writeKidFile(kidId, "words.json", words);
  }
  const tasks = await readKidFile(kidId, "tasks.json", []);
  if (tasks.some((t) => moves(item(t)))) {
    for (const t of tasks) if (moves(item(t))) t.topicId = topicId;
    await writeKidFile(kidId, "tasks.json", tasks);
  }
  for (const job of await inbox(kidId)) {
    if (!moves({ topicId: job.topicId, materialId: job.materialId }) && !(job.materialId && ids.has(job.materialId)) && !jobIds.has(job.id)) continue;
    job.topicId = topicId;
    delete job.suggestedTopic;
    await saveJob(kidId, job);
  }
  for (const sheet of await listWorksheets(kidId)) {
    if (sheet.topicId && moves({ topicId: sheet.topicId })) { sheet.topicId = topicId; await writeWorksheet(kidId, sheet); }
  }
}
