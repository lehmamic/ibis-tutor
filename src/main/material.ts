// material.ts – Material: photos, PDFs and texts, and what became of them.
//
// You do not choose a subject before uploading: Claude finds subject and topic (see jobs.ts).
// The kid can correct that while it waits for approval, the parents any time.
//
// One place for each fact: material.json only lists what was uploaded (file or text) and its job.
// Subject, topic, goal, tags and status live in the job (inbox/<job>.json). materialList puts the two
// together for the pages, so nothing has to be copied from the job to the entry and back.
// Every word and task made from material knows it by materialId and jobId.

import { locked, practiceLock, readKidFile, recentSessions, writeKidFile } from "./storage.ts";
import { newId } from "./learning.ts";
import { inbox, saveJob } from "./jobs.ts";
import { DEFAULT_TOPIC, dropIfEmpty, findOrMakeTopic, findTopic, readTopics } from "./topics.ts";
import { moveMaterialCountNow } from "./subjects.ts";
import { canonicalTopic } from "../shared/topics.ts";
import type { Job, MaterialEntry, MaterialFile } from "../shared/types.ts";
import { KidError } from "./errors.ts";

const text = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

// A new entry for an upload. The caller holds the content lock and writes the job right after (jobs.ts).
export async function addEntryNow(kidId: string, source: { source: "file" | "text"; file?: string; text?: string }, jobId: string): Promise<MaterialFile> {
  const list = await readKidFile(kidId, "material.json", []);
  const entry: MaterialFile = { id: newId("m"), source: source.source, ...(source.file ? { file: source.file } : {}), ...(source.text ? { text: text(source.text, 4000) } : {}),
    jobId, created: new Date().toISOString() };
  await writeKidFile(kidId, "material.json", [...list, entry]);
  return entry;
}

// Each entry with what its job knows. An entry whose job file is gone (deleted by hand) shows as failed.
export async function materialList(kidId: string): Promise<MaterialEntry[]> {
  const [list, jobs] = await Promise.all([readKidFile(kidId, "material.json", []), inbox(kidId)]);
  return list.map((e) => view(e, jobs.find((j) => j.id === e.jobId)));
}
const view = (e: MaterialFile, job: Job | undefined): MaterialEntry => ({
  id: e.id, source: e.source, ...(e.file ? { file: e.file } : {}), ...(e.text ? { text: e.text } : {}), jobId: e.jobId, created: e.created,
  subject: job?.subjectId || null, ...(job?.topicId ? { topicId: job.topicId } : {}), topics: job?.topics ?? [], ...(job?.goalId ? { goalId: job.goalId } : {}),
  status: job?.status ?? "failed", words: job?.result?.words.length ?? 0, tasks: job?.result?.tasks.length ?? 0,
});

// The job of a material, for a change. Material without its job cannot be changed any more.
async function jobOf(kidId: string, materialId: string): Promise<{ entry: MaterialFile; job: Job }> {
  const entry = (await readKidFile(kidId, "material.json", [])).find((e) => e.id === materialId);
  if (!entry) throw new KidError("Dieses Material gibt es nicht mehr. Lade die Seite neu.");
  const job = (await inbox(kidId)).find((j) => j.id === entry.jobId);
  if (!job) throw new KidError("Zu diesem Material fehlt, was Ibis darin gefunden hat. Lade es nochmals hoch.");
  return { entry, job };
}

// Correct subject, tags or goal. The kid may do it while the material waits; the parents always.
// Runs under the content lock: approving at the same time would rewrite the same files.
export function correctMaterial(kidId: string, materialId: string, change: { subject?: string; topics?: string[]; goalId?: string }, parents: boolean): Promise<MaterialEntry> {
  return locked(practiceLock(kidId), () => correctNow(kidId, materialId, change, parents));
}
async function correctNow(kidId: string, materialId: string, change: { subject?: string; topics?: string[]; goalId?: string }, parents: boolean): Promise<MaterialEntry> {
  const { entry, job } = await jobOf(kidId, materialId);
  if (job.status === "running") throw new KidError("Ibis liest dieses Material noch. Versuch es gleich nochmals.");
  if (!parents && !["waiting", "failed"].includes(job.status)) throw new KidError("Nur die Eltern können freigegebenes Material ändern.");
  const subject = change.subject !== undefined ? (await readKidFile(kidId, "subjects.json", [])).find((s) => s.id === change.subject) : undefined;
  if (change.subject !== undefined && !subject) throw new KidError("Dieses Fach gibt es nicht mehr. Lade die Seite neu.");
  if (change.goalId && !(await readKidFile(kidId, "goals.json", [])).some((g) => g.id === change.goalId)) throw new KidError("Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.");

  const before = job.subjectId; // the subject the material had
  const moving = !!subject && !!before && before !== subject.id;
  const oldTopic = await findTopic(kidId, job.topicId);
  if (subject) { job.subjectId = subject.id; job.subject = subject.name; }
  if (moving) {
    // Another subject: the topic goes along by its name. Approved material needs it now (its words and
    // tasks move there); waiting material gets it when it is approved.
    if (job.status === "approved") job.topicId = (await findOrMakeTopic(kidId, subject!.id, oldTopic?.name || DEFAULT_TOPIC, true)).id;
    else { delete job.topicId; if (oldTopic) job.suggestedTopic = oldTopic.name; }
  }
  if (change.topics) job.topics = change.topics.map((t) => text(t, 60)).filter(Boolean).slice(0, 8);
  if (change.goalId !== undefined) { if (change.goalId) job.goalId = change.goalId; else delete job.goalId; }
  await saveJob(kidId, job);

  // Approved material: its words and tasks move along (they know the material by its id).
  if (job.status === "approved" && (moving || change.topics)) {
    const own = (x: { materialId?: string }) => x.materialId === materialId;
    const tasks = await readKidFile(kidId, "tasks.json", []);
    if (moving) { for (const t of tasks) if (own(t)) { t.subject = job.subjectId; t.topicId = job.topicId; } await writeKidFile(kidId, "tasks.json", tasks); }
    const words = await readKidFile(kidId, "words.json", []);
    for (const w of words) if (own(w)) {
      if (moving) { w.subject = job.subjectId; w.topicId = job.topicId; }
      if (change.topics?.[0]) w.topic = text(change.topics[0], 60);
    }
    await writeKidFile(kidId, "words.json", words);
    if (moving) await moveMaterialCountNow(kidId, before, job.subjectId, job.id, job.result?.stumblingBlocks ?? []);
  }
  if (moving) await dropIfEmpty(kidId, oldTopic?.id); // a topic Ibis made for it in the wrong subject goes away
  return view(entry, job);
}

// Parents take material back: its words and tasks disappear from practising.
export function withdrawMaterial(kidId: string, materialId: string): Promise<void> {
  return locked(practiceLock(kidId), async () => {
    const { job } = await jobOf(kidId, materialId);
    await writeKidFile(kidId, "tasks.json", (await readKidFile(kidId, "tasks.json", [])).filter((t) => t.materialId !== materialId));
    await writeKidFile(kidId, "words.json", (await readKidFile(kidId, "words.json", [])).filter((w) => w.materialId !== materialId));
    job.status = "rejected";
    await saveJob(kidId, job);
    await dropIfEmpty(kidId, job.topicId);
  });
}

// For the parents: subject → topic → entries, each with how well the kid solves its tasks.
export async function materialOverview(kidId: string): Promise<object> {
  const [list, subjects, goals, tasks, sessions, jobs, topicList] = await Promise.all([
    materialList(kidId), readKidFile(kidId, "subjects.json", []), readKidFile(kidId, "goals.json", []),
    readKidFile(kidId, "tasks.json", []), recentSessions(kidId, 200), inbox(kidId), readTopics(kidId),
  ]);
  const record: Record<string, { right: number; all: number }> = {};
  for (const s of sessions) for (const t of s.tasks) if (t.taskId) { const r = (record[t.taskId] ??= { right: 0, all: 0 }); r.all++; if (t.correct) r.right++; }
  const bySubject = new Map<string, Map<string, object[]>>();
  for (const e of list.slice().sort((a, b) => b.created.localeCompare(a.created))) {
    const subject = subjects.find((s) => s.id === e.subject)?.name ?? "Ohne Fach";
    const topic = canonicalTopic(topicList, e.topicId)?.name || e.topics[0] || "Allgemein";
    const done = tasks.filter((t) => t.materialId === e.id).map((t) => record[t.id]).filter(Boolean);
    const all = done.reduce((n, r) => n + r.all, 0);
    const item = {
      id: e.id, source: e.source, title: jobs.find((j) => j.id === e.jobId)?.title ?? (e.text?.slice(0, 40) || e.file || "Material"),
      created: e.created, status: e.status, words: e.words, tasks: e.tasks, topics: e.topics,
      goal: goals.find((g) => g.id === e.goalId)?.title, solveRate: all ? done.reduce((n, r) => n + r.right, 0) / all : null,
    };
    const topics = bySubject.get(subject) ?? new Map<string, object[]>();
    topics.set(topic, [...(topics.get(topic) ?? []), item]);
    bySubject.set(subject, topics);
  }
  return [...bySubject.entries()].map(([subject, topics]) => ({ subject, topics: [...topics.entries()].map(([topic, entries]) => ({ topic, entries })) }));
}
