// topics.ts – The topics of a subject (topics.json), e.g. "Dezimalzahlen" in Mathe or "Unité 2" in Französisch.
//
// Material, words and exercises belong to one topic (topicId). So a practice, a worksheet or new exercises
// can stay inside one topic, and Ibis does not have to read everything of a subject to find what fits.
// Claude suggests the topic when it reads material (jobs.ts); the topic is made when the material is approved.
// The kid can rename topics, mark them as done, merge two and move material from one topic to another.
//
// Two rules keep this safe while Ibis works at the same time:
//  - Every change of content (topics, material, inbox jobs, words, tasks) runs under the one practice lock
//    of the kid (storage.practiceLock). Approving material, correcting and moving all queue there.
//  - A merged topic is never deleted. It stays with mergedInto, so an id that a running job, an open
//    practice or a saved session still holds leads to the topic that took over (shared/topics.ts).

import path from "node:path";
import { kidFolder, locked, practiceLock, readJson, readKidFile, writeKidFile } from "./storage.ts";
import { listWorksheets, newId } from "./learning.ts";
import { inbox, saveJob } from "./jobs.ts";
import { canonicalTopic, liveTopics } from "../shared/topics.ts";
import type { Topic, TopicStatus } from "../shared/types.ts";

// The topic for everything from before topics existed (migration v5) and for material without a topic name.
export const DEFAULT_TOPIC = "Bisheriger Stoff";

// The kid reads these messages on the topic page: German.
export const GONE = "Dieses Thema gibt es nicht mehr. Lade die Seite neu.";
export const cleanTopicName = (name: unknown): string => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
const same = (a: string, b: string) => a.localeCompare(b, "de", { sensitivity: "base" }) === 0;
const checkTopicId = (id: unknown): string => {
  if (typeof id !== "string" || !/^[a-z0-9-]{1,60}$/.test(id)) throw new Error("Dieses Thema gibt es nicht.");
  return id;
};

// All topics, merged ones included. Broken entries (e.g. after a hand edit) are left out instead of crashing.
export const readTopics = async (kidId: string): Promise<Topic[]> => {
  const list: unknown = await readKidFile(kidId, "topics.json", []);
  return Array.isArray(list) ? list.filter((t): t is Topic => !!t && typeof t.id === "string" && typeof t.subject === "string" && typeof t.name === "string")
    .map((t) => ({ ...t, status: t.status === "done" ? "done" : "active", created: typeof t.created === "string" ? t.created : "" })) : [];
};

// The live topic an id stands for (following merges).
export const findTopic = async (kidId: string, id: string | undefined): Promise<Topic | undefined> => canonicalTopic(await readTopics(kidId), id);

// The live topic with this name in the subject, or a new one. Callers hold the practice lock.
export async function findOrMakeTopic(kidId: string, subjectId: string, name: string, fromMaterial = false): Promise<Topic> {
  const clean = cleanTopicName(name) || DEFAULT_TOPIC;
  const topics = await readTopics(kidId);
  const found = liveTopics(topics).find((t) => t.subject === subjectId && same(t.name, clean));
  if (found) {
    if (fromMaterial) await reopen(kidId, topics, found);
    return found;
  }
  const topic: Topic = { id: newId("tp"), subject: subjectId, name: clean, status: "active", created: new Date().toISOString(), ...(fromMaterial ? { fromMaterial: true } : {}) };
  await writeKidFile(kidId, "topics.json", [...topics, topic]);
  return topic;
}

// New material for a closed topic: it is current again. Callers hold the practice lock.
export async function reopen(kidId: string, topics: Topic[], topic: Topic): Promise<void> {
  if (topic.status !== "done") return;
  topic.status = "active";
  await writeKidFile(kidId, "topics.json", topics);
}

// A new topic, made by hand.
export function addTopic(kidId: string, subjectId: string, name: string): Promise<Topic> {
  return locked(practiceLock(kidId), async () => {
    const clean = cleanTopicName(name);
    if (!clean) throw new Error("Gib dem Thema einen Namen.");
    const subjects = await readKidFile(kidId, "subjects.json", []);
    if (!subjects.some((s) => s.id === subjectId)) throw new Error("Dieses Fach gibt es nicht mehr. Lade die Seite neu.");
    if (liveTopics(await readTopics(kidId)).some((t) => t.subject === subjectId && same(t.name, clean))) throw new Error(`Das Thema «${clean}» gibt es schon.`);
    return findOrMakeTopic(kidId, subjectId, clean);
  });
}

// Rename a topic, or mark it as done (only for repeating) or active again.
export function updateTopic(kidId: string, topicId: string, change: { name?: string; status?: TopicStatus }): Promise<Topic> {
  return locked(practiceLock(kidId), async () => {
    const topics = await readTopics(kidId);
    const topic = canonicalTopic(topics, checkTopicId(topicId));
    if (!topic) throw new Error(GONE);
    if (change.name !== undefined) {
      const clean = cleanTopicName(change.name);
      if (!clean) throw new Error("Gib dem Thema einen Namen.");
      if (liveTopics(topics).some((t) => t !== topic && t.subject === topic.subject && same(t.name, clean))) throw new Error(`Das Thema «${clean}» gibt es schon.`);
      topic.name = clean;
    }
    if (change.status !== undefined) {
      if (change.status !== "active" && change.status !== "done") throw new Error("Ein Thema ist «aktuell» oder «abgeschlossen».");
      topic.status = change.status;
    }
    delete topic.fromMaterial; // the kid decided about it now
    await writeKidFile(kidId, "topics.json", topics);
    return topic;
  });
}

// Merge a topic into another one of the same subject. The old topic stays as a pointer (mergedInto), and
// everything saved with its id is moved over at once, so the files stay tidy. What still holds the old id
// in memory (a running job, an open practice) finds the new topic through the pointer.
export function mergeTopic(kidId: string, topicId: string, intoId: string): Promise<{ from: Topic; into: Topic }> {
  return locked(practiceLock(kidId), async () => {
    const topics = await readTopics(kidId);
    const from = canonicalTopic(topics, checkTopicId(topicId));
    const into = canonicalTopic(topics, checkTopicId(intoId));
    if (!from || !into) throw new Error(GONE);
    if (from === into) throw new Error("Ein Thema kann nicht in sich selbst aufgehen.");
    if (from.subject !== into.subject) throw new Error("Nur Themen im gleichen Fach lassen sich zusammenführen.");
    from.mergedInto = into.id;
    if (from.status === "active") into.status = "active"; // what was current stays current in the topic it went into
    await writeKidFile(kidId, "topics.json", topics);
    await retag(kidId, { topics: new Set([from.id]) }, into.id);
    return { from, into }; // the topics the ids led to (an id may have been merged before)
  });
}

// Move one material (and its words, exercises and inbox job) to another topic of the same subject.
export function moveMaterial(kidId: string, materialId: string, topicId: string): Promise<void> {
  return locked(practiceLock(kidId), async () => {
    const list = await readKidFile(kidId, "material.json", []);
    const entry = list.find((e) => e.id === materialId);
    if (!entry) throw new Error("Dieses Material gibt es nicht mehr. Lade die Seite neu.");
    const topic = await findTopic(kidId, checkTopicId(topicId));
    if (!topic) throw new Error(GONE);
    if (entry.subject !== topic.subject) throw new Error("Das Thema gehört zu einem anderen Fach.");
    if (entry.status === "running") throw new Error("Ibis liest dieses Material noch. Versuch es gleich nochmals.");
    // Older words and tasks know their material only by the job's title (like addToPractice), but only
    // when no other material of the subject has the same title.
    const jobs = await inbox(kidId);
    const job = entry.jobId ? jobs.find((j) => j.id === entry.jobId) : undefined;
    const unique = !!job?.title && jobs.filter((j) => j.title === job.title && j.subjectId === entry.subject).length === 1;
    const before = entry.topicId;
    await retag(kidId, { material: entry.id, job: job?.id, title: unique ? { title: job!.title, subject: entry.subject! } : undefined }, topic.id);
    const now = await readTopics(kidId);
    const target = canonicalTopic(now, topic.id);
    if (target) await reopen(kidId, now, target); // material moved in: the topic is current again
    await dropIfEmpty(kidId, before);
  });
}

// A topic Ibis made for material (fromMaterial) that nothing uses any more is removed: material moved
// away, corrected to another subject, or withdrawn. Topics the kid made or decided about stay.
// Callers hold the practice lock.
export async function dropIfEmpty(kidId: string, topicId: string | undefined): Promise<void> {
  const topics = await readTopics(kidId);
  const topic = canonicalTopic(topics, topicId);
  if (!topic?.fromMaterial || topics.some((t) => t.mergedInto === topic.id)) return;
  // An open practice on it keeps it (the practice must find its topic); it goes away the next time it is empty.
  const practice = await readJson<{ topicId?: string } | null>(path.join(kidFolder(kidId), "tutor", "current.json"), null);
  if (canonicalTopic(topics, practice?.topicId)?.id === topic.id) return;
  const here = (id?: string) => canonicalTopic(topics, id)?.id === topic.id;
  const [material, words, tasks, jobs, sheets] = await Promise.all([
    readKidFile(kidId, "material.json", []), readKidFile(kidId, "words.json", []), readKidFile(kidId, "tasks.json", []), inbox(kidId), listWorksheets(kidId),
  ]);
  const used = material.some((m) => here(m.topicId) && m.status !== "rejected" && m.status !== "failed")
    || words.some((w) => here(w.topicId)) || tasks.some((t) => here(t.topicId))
    || jobs.some((j) => here(j.topicId) && (j.status === "running" || j.status === "waiting")) || sheets.some((w) => here(w.topicId));
  if (!used) await writeKidFile(kidId, "topics.json", topics.filter((t) => t !== topic));
}

// What a retag moves: everything with one of these topics (a merge), or one material with what was made from it (a move).
type Which = { topics?: Set<string>; material?: string; job?: string; title?: { title: string; subject: string } };

// Sets the topic of everything that matches: material, words, tasks and inbox jobs.
// Callers hold the practice lock, so nobody else writes these files in between.
async function retag(kidId: string, which: Which, topicId: string): Promise<void> {
  const byTopic = (id?: string) => !!id && !!which.topics?.has(id);
  const made = (x: { topicId?: string; materialId?: string; source?: string; subject?: string }) =>
    byTopic(x.topicId) || (!!which.material && x.materialId === which.material)
    || (!!which.title && !x.materialId && x.source === which.title.title && x.subject === which.title.subject);

  const material = await readKidFile(kidId, "material.json", []);
  const entries = material.filter((e) => byTopic(e.topicId) || e.id === which.material);
  for (const e of entries) e.topicId = topicId;
  if (entries.length) await writeKidFile(kidId, "material.json", material);

  const words = await readKidFile(kidId, "words.json", []);
  if (words.some(made)) { for (const w of words) if (made(w)) w.topicId = topicId; await writeKidFile(kidId, "words.json", words); }
  const tasks = await readKidFile(kidId, "tasks.json", []);
  if (tasks.some(made)) { for (const t of tasks) if (made(t)) t.topicId = topicId; await writeKidFile(kidId, "tasks.json", tasks); }

  for (const job of await inbox(kidId)) {
    if (!byTopic(job.topicId) && job.id !== which.job && !(which.material && job.materialId === which.material)) continue;
    job.topicId = topicId;
    delete job.suggestedTopic;
    await saveJob(kidId, job);
  }
  // Worksheets are not rewritten: a sheet with the id of a merged topic leads on through the pointer
  // (canonicalTopic), and their own writers (checking a returned sheet) never race with a merge.
}
