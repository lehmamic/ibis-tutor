// topics.ts – The topics of a subject (topics.json), e.g. "Dezimalzahlen" in Mathe or "Unité 2" in Französisch.
//
// Material, words and exercises belong to one topic (topicId). So a practice, a worksheet or new exercises
// can stay inside one topic, and Ibis does not have to read everything of a subject to find what fits.
// Claude suggests the topic when it reads material (jobs.ts); the topic is made when the material is approved.
// The kid can rename topics, mark them as done, merge two and move material from one topic to another.
//
// Three rules keep this safe while Ibis works at the same time:
//  - Every change of content (topics, material, inbox jobs, words, tasks) runs under the one content lock
//    of the kid (storage.practiceLock). Approving material, correcting and moving all queue there.
//  - The topic of a material is kept in one place, its job. Its words and tasks know the material by
//    materialId, so moving it never has to guess (see material.ts).
//  - A merged topic is never deleted. It stays with mergedInto, so an id that a running job, an open
//    practice or a saved session still holds leads to the topic that took over (shared/topics.ts).

import path from "node:path";
import { kidFolder, locked, planLock, practiceLock, readJson, readKidFile, writeKidFile } from "./storage.ts";
import { listWorksheets, newId } from "./learning.ts";
import { inbox, saveJob } from "./jobs.ts";
import { retagTopic, retagTopicNow } from "./goals.ts";
import { canonicalTopic, liveScope, liveTopics, practiceScope, sameName, sheetTopic } from "../shared/topics.ts";
import type { Topic, TopicStatus } from "../shared/types.ts";
import { KidError } from "./errors.ts";

// The topic for everything from before topics existed (migration v5) and for material without a topic name.
export const DEFAULT_TOPIC = "Bisheriger Stoff";

// The kid reads these messages on the topic page: German.
export const GONE = "Dieses Thema gibt es nicht mehr. Lade die Seite neu.";
export const cleanTopicName = (name: unknown): string => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
const same = sameName;
const checkTopicId = (id: unknown): string => {
  if (typeof id !== "string" || !/^[a-z0-9-]{1,60}$/.test(id)) throw new KidError("Dieses Thema gibt es nicht.");
  return id;
};

// All topics, merged ones included (readKidFile leaves out broken entries, see shared/normalize.ts).
export const readTopics = (kidId: string): Promise<Topic[]> => readKidFile(kidId, "topics.json", []);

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
    if (!clean) throw new KidError("Gib dem Thema einen Namen.");
    const subjects = await readKidFile(kidId, "subjects.json", []);
    if (!subjects.some((s) => s.id === subjectId)) throw new KidError("Dieses Fach gibt es nicht mehr. Lade die Seite neu.");
    if (liveTopics(await readTopics(kidId)).some((t) => t.subject === subjectId && same(t.name, clean))) throw new KidError(`Das Thema «${clean}» gibt es schon.`);
    return findOrMakeTopic(kidId, subjectId, clean);
  });
}

// Rename a topic, or mark it as done (only for repeating) or active again.
export function updateTopic(kidId: string, topicId: string, change: { name?: string; status?: TopicStatus }): Promise<Topic> {
  return locked(practiceLock(kidId), async () => {
    const topics = await readTopics(kidId);
    const topic = canonicalTopic(topics, checkTopicId(topicId));
    if (!topic) throw new KidError(GONE);
    if (change.name !== undefined) {
      const clean = cleanTopicName(change.name);
      if (!clean) throw new KidError("Gib dem Thema einen Namen.");
      if (liveTopics(topics).some((t) => t !== topic && t.subject === topic.subject && same(t.name, clean))) throw new KidError(`Das Thema «${clean}» gibt es schon.`);
      topic.name = clean;
    }
    if (change.status !== undefined) {
      if (change.status !== "active" && change.status !== "done") throw new KidError("Ein Thema ist «aktuell» oder «abgeschlossen».");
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
    if (!from || !into) throw new KidError(GONE);
    if (from === into) throw new KidError("Ein Thema kann nicht in sich selbst aufgehen.");
    if (from.subject !== into.subject) throw new KidError("Nur Themen im gleichen Fach lassen sich zusammenführen.");
    from.mergedInto = into.id;
    delete into.fromMaterial; // the kid decided about it: it is the kid's now and never goes away by itself
    if (from.status === "active") into.status = "active"; // what was current stays current in the topic it went into
    await writeKidFile(kidId, "topics.json", topics);
    await retag(kidId, { topics: new Set([from.id]) }, into.id);
    await retagTopic(kidId, from.id, into.id); // learning goals and plan steps (plan lock, see goals.ts)
    return { from, into }; // the topics the ids led to (an id may have been merged before)
  });
}

// Move one material (its job, words and exercises) to another topic of the same subject.
export function moveMaterial(kidId: string, materialId: string, topicId: string): Promise<void> {
  return locked(practiceLock(kidId), () => moveMaterialNow(kidId, materialId, topicId));
}
// The same, for callers that hold the content lock (material.ts, correcting the topic).
export async function moveMaterialNow(kidId: string, materialId: string, topicId: string): Promise<void> {
  const entry = (await readKidFile(kidId, "material.json", [])).find((e) => e.id === materialId);
  const job = entry && (await inbox(kidId)).find((j) => j.id === entry.jobId);
  if (!entry || !job) throw new KidError("Dieses Material gibt es nicht mehr. Lade die Seite neu.");
  const topic = await findTopic(kidId, checkTopicId(topicId));
  if (!topic) throw new KidError(GONE);
  if (job.subjectId !== topic.subject) throw new KidError("Das Thema gehört zu einem anderen Fach.");
  if (job.status === "running") throw new KidError("Ibis liest dieses Material noch. Versuch es gleich nochmals.");
  const before = job.topicId;
  await retag(kidId, { material: entry.id, job: job.id }, topic.id);
  const now = await readTopics(kidId);
  const target = canonicalTopic(now, topic.id);
  if (target && job.status === "approved") await reopen(kidId, now, target); // material moved in: current again (waiting material: on approval, as in the inbox)
  await dropIfEmpty(kidId, before, target?.id); // the topic it left: see dropIfEmpty
}

// The scope of a plan step (shared/topics.ts, practiceScope): its topic, else its goal's topics, as live ids.
// [] is the whole subject.
export async function stepScope(kidId: string, step: { topicId?: string; goalId?: string }): Promise<string[]> {
  const goal = step.goalId ? (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === step.goalId) : undefined;
  return practiceScope(await readTopics(kidId), step, goal);
}

// What a practice covered, in words for Ibis: its goal and topics by name ("" is the whole subject). The one way
// every message names a practice (the start, the end, the last sessions, a practice done alone), so Ibis never
// gets a bare id or a scope that differs from what was practised.
export function scopeText(topics: Topic[], goals: { id: string; title: string }[], p: { goalId?: string; topicId?: string; topicIds?: string[] }): string {
  const ids = liveScope(topics, p.topicIds ?? (p.topicId ? [p.topicId] : []));
  const goal = p.goalId ? goals.find((g) => g.id === p.goalId) : undefined;
  return [goal && `goal "${goal.title}"`, ids.length && `topics ${ids.map((id) => `"${topics.find((t) => t.id === id)?.name}"`).join(", ")}`].filter(Boolean).join(", ");
}

// What happens to a topic Ibis made for material (fromMaterial) once its material left (moved to another topic,
// corrected to another subject, withdrawn). The one rule for every way material leaves; topics the kid made stay.
//   • content still uses it (inUse): it stays.
//   • a learning goal or an open step is about it (the kid chose it): with a topic of the same subject the
//     material went to (movedTo), it goes into that one like a merge, and the goals and steps follow; else it stays.
//   • else it is removed, together with the topics merged into it earlier (they only led to it).
// Callers hold the practice lock (content); the goals and the plan are checked and changed under the plan lock
// (order content, then plan), so a goal saved meanwhile cannot end up on a removed topic.
export async function dropIfEmpty(kidId: string, topicId: string | undefined, movedTo?: string): Promise<void> {
  const topics = await readTopics(kidId);
  const topic = canonicalTopic(topics, topicId);
  if (!topic?.fromMaterial || (await inUse(kidId, topics, topic))) return;
  // a topic of the kid went into it (also before mergeTopic cleared fromMaterial): the kid decided about it
  if (topics.some((t) => t.mergedInto === topic.id && !t.fromMaterial)) return;
  const into = canonicalTopic(topics, movedTo);
  const here = (id?: string) => canonicalTopic(topics, id)?.id === topic.id;
  await locked(planLock(kidId), async () => {
    const [goals, plan] = await Promise.all([readKidFile(kidId, "goals.json", []), readKidFile(kidId, "plan.json", [])]);
    const chosen = goals.some((g) => g.status === "active" && (g.topicIds ?? []).some(here)) || plan.some((s) => s.status === "open" && here(s.topicId));
    if (chosen) {
      if (!into || into.id === topic.id || into.subject !== topic.subject) return;
      topic.mergedInto = into.id;
      await writeKidFile(kidId, "topics.json", topics);
      await retagTopicNow(kidId, topic.id, into.id);
      return;
    }
    // the topics merged into it go too, when Ibis made them (a topic of the kid never goes away by itself)
    await writeKidFile(kidId, "topics.json", topics.filter((t) => t !== topic && !(here(t.id) && t.fromMaterial)));
  });
}

// Does content still use the topic: words, tasks, material (jobs), worksheets, or an open practice (it must find
// its topic again)? Goals and steps are not content: they are the kid's choice (see dropIfEmpty).
async function inUse(kidId: string, topics: Topic[], topic: Topic): Promise<boolean> {
  const here = (id?: string) => canonicalTopic(topics, id)?.id === topic.id;
  const practice = await readJson<{ topicId?: string; topicIds?: string[] } | null>(path.join(kidFolder(kidId), "tutor", "current.json"), null);
  const [words, tasks, jobs, sheets] = await Promise.all([
    readKidFile(kidId, "words.json", []), readKidFile(kidId, "tasks.json", []), inbox(kidId), listWorksheets(kidId),
  ]);
  return [...(practice?.topicIds ?? []), practice?.topicId].some(here) || words.some((w) => here(w.topicId)) || tasks.some((t) => here(t.topicId))
    || jobs.some((j) => here(j.topicId) && j.status !== "rejected" && j.status !== "failed") || sheets.some((w) => sheetTopic(topics, w, tasks)?.id === topic.id);
}

// What a retag moves: everything with one of these topics (a merge), or one material with what was made from it (a move).
type Which = { topics?: Set<string>; material?: string; job?: string };

// Sets the topic of everything that matches: inbox jobs, words and tasks (material.json holds no topic).
// Callers hold the content lock, so nobody else writes these files in between.
async function retag(kidId: string, which: Which, topicId: string): Promise<void> {
  const byTopic = (id?: string) => !!id && !!which.topics?.has(id);
  const made = (x: { topicId?: string; materialId?: string }) => byTopic(x.topicId) || (!!which.material && x.materialId === which.material);

  const words = await readKidFile(kidId, "words.json", []);
  if (words.some(made)) { for (const w of words) if (made(w)) w.topicId = topicId; await writeKidFile(kidId, "words.json", words); }
  const tasks = await readKidFile(kidId, "tasks.json", []);
  if (tasks.some(made)) { for (const t of tasks) if (made(t)) t.topicId = topicId; await writeKidFile(kidId, "tasks.json", tasks); }

  for (const job of await inbox(kidId)) {
    if (!byTopic(job.topicId) && job.id !== which.job) continue;
    job.topicId = topicId;
    delete job.suggestedTopic;
    await saveJob(kidId, job);
  }
  // Worksheets are not rewritten: a sheet with the id of a merged topic leads on through the pointer
  // (canonicalTopic), and their own writers (checking a returned sheet) never race with a merge.
}
