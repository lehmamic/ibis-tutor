// material.ts – Material: photos, PDFs and texts, and what became of them.
//
// Files uploaded together are one material (e.g. the pages of a chapter): one entry, one job, one approval.
// You do not choose a subject before uploading: Claude finds subject and topic (see infrastructure/jobs/JobRunner.ts). Uploaded from a
// subject or topic page, the material keeps that subject and topic. The kid can correct it while it waits
// for approval, the parents any time.
//
// One place for each fact: material.json only lists what was uploaded (file or text) and its job.
// Subject, topic, goal, tags and status live in the job (inbox/<job>.json). materialList puts the two
// together for the pages, so nothing has to be copied from the job to the entry and back.
// Every word and task made from material knows it by materialId and jobId.

import { locked, practiceLock, readKidFile, recentSessions, writeKidFile } from "../persistence/storage.ts";
import { newId } from "../events/learning.ts";
import { inbox, saveJob } from "../jobs/JsonJobRepository.ts";
import { DEFAULT_TOPIC, GONE, cleanTopicName, dropIfEmpty, findOrMakeTopic, findTopic, moveMaterialNow, readTopics } from "../content/topics.ts";
import { findOrMakeSubjectNow, moveMaterialCountNow } from "../content/subjects.ts";
import { canonicalTopic, liveTopics, sameName } from "../../../shared/views/topics.ts";
import type { Job, MaterialEntry, MaterialFile } from "../../../shared/views/material.ts";
import type { MaterialChange } from "../../../shared/contracts/inputs.ts";
import { KidError } from "../../domain/KidError.ts";
import { uploadedName } from "../../../shared/contracts/material.ts";

const text = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

// What was uploaded: files (names in material/) or a text.
export type MaterialSource = { source: "file" | "text"; files?: string[]; text?: string };

// A new entry for an upload (all its files, or a text). The caller holds the content lock and writes the job right after (infrastructure/jobs/JobRunner.ts).
export async function addEntryNow(kidId: string, source: MaterialSource, jobId: string): Promise<MaterialFile> {
  const list = await readKidFile(kidId, "material.json", []);
  const entry: MaterialFile = { id: newId("m"), source: source.source, files: source.files ?? [], ...(source.text ? { text: text(source.text, 4000) } : {}),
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
  id: e.id, source: e.source, files: e.files, ...(e.text ? { text: e.text } : {}), jobId: e.jobId, created: e.created,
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

// Correct subject, topic, tags or goal. The kid may do it while the material waits; the parents always.
// Subject and topic come by id (one in the list) or by name (typed in: an existing one with that name, else
// a new one: made at once for approved material, on approval for waiting material, like Claude's suggestions).
// Runs under the content lock: approving at the same time would rewrite the same files.
export function correctMaterial(kidId: string, materialId: string, change: MaterialChange, parents: boolean): Promise<MaterialEntry> {
  return locked(practiceLock(kidId), () => correctNow(kidId, materialId, change, parents));
}
async function correctNow(kidId: string, materialId: string, change: MaterialChange, parents: boolean): Promise<MaterialEntry> {
  const { entry, job } = await jobOf(kidId, materialId);
  if (job.status === "running") throw new KidError("Ibis liest dieses Material noch. Versuch es gleich nochmals.");
  if (!parents && !["waiting", "failed"].includes(job.status)) throw new KidError("Nur die Eltern können freigegebenes Material ändern.");
  if (change.goalId && !(await readKidFile(kidId, "goals.json", [])).some((g) => g.id === change.goalId)) throw new KidError("Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.");
  const approved = job.status === "approved";

  // The subject: by id, or by name.
  const subjects = await readKidFile(kidId, "subjects.json", []);
  let subject = change.subject !== undefined ? subjects.find((s) => s.id === change.subject) : undefined;
  if (change.subject !== undefined && !subject) throw new KidError("Dieses Fach gibt es nicht mehr. Lade die Seite neu.");
  let newSubject = ""; // a name for a subject made on approval
  if (change.subjectName !== undefined) {
    const name = text(change.subjectName, 30);
    if (!name) throw new KidError("Gib dem Fach einen Namen.");
    subject = subjects.find((s) => sameName(s.name, name)) ?? (approved ? await findOrMakeSubjectNow(kidId, { name }, true) : undefined);
    if (!subject) newSubject = name;
  }

  const before = job.subjectId; // the subject the material had
  const moving = !!subject && !!before && before !== subject.id;
  const oldTopic = await findTopic(kidId, job.topicId);
  if (subject) { job.subjectId = subject.id; job.subject = subject.name; delete job.suggestedSubject; }
  if (newSubject) { // waiting material: the topic goes along by its name, both are made on approval
    if (oldTopic) job.suggestedTopic = oldTopic.name;
    job.subjectId = ""; job.subject = ""; job.suggestedSubject = newSubject; delete job.topicId;
  }
  if (moving) {
    // Another subject: the topic goes along by its name. Approved material needs it now (its words and
    // tasks move there); waiting material gets it when it is approved.
    if (approved) job.topicId = (await findOrMakeTopic(kidId, subject!.id, oldTopic?.name || DEFAULT_TOPIC)).id;
    else { delete job.topicId; if (oldTopic) job.suggestedTopic = oldTopic.name; }
  }

  // The topic: by id, or by name. Approved material moves there with its words and tasks (below).
  let moveTo: string | undefined;
  if (change.topicId !== undefined || change.topicName !== undefined) {
    const name = cleanTopicName(change.topicName);
    const all = await readTopics(kidId);
    const target = change.topicId ? canonicalTopic(all, change.topicId)
      : liveTopics(all).find((t) => t.subject === job.subjectId && sameName(t.name, name));
    if (change.topicId && (!target || target.subject !== job.subjectId)) throw new KidError(GONE);
    if (!target && !name) throw new KidError("Gib dem Thema einen Namen.");
    if (approved) moveTo = (target ?? (await findOrMakeTopic(kidId, job.subjectId, name))).id;
    else if (target) { job.topicId = target.id; delete job.suggestedTopic; }
    else { delete job.topicId; job.suggestedTopic = name; }
  }
  // What a person chose wins over what Claude finds: reading failed material again («Nochmals versuchen») keeps it.
  // Only the subject chosen: a topic carried along by its name is a suggestion again, so reading it again finds
  // the topic in the new subject (an earlier chosen topic belonged to the old subject).
  if (change.topicId !== undefined || change.topicName !== undefined) job.chosen = "topic";
  else if (change.subject !== undefined || change.subjectName !== undefined) job.chosen = "subject";
  if (change.topics) job.topics = change.topics.map((t) => text(t, 60)).filter(Boolean).slice(0, 8);
  if (change.goalId !== undefined) { if (change.goalId) job.goalId = change.goalId; else delete job.goalId; }
  // The goal belongs to the material's subject: after a move to another subject a goal of the old one falls away
  // (as for files uploaded together), so Ibis never asks about a goal that cannot take it.
  if (job.goalId && (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === job.goalId)?.subject !== job.subjectId) delete job.goalId;
  await saveJob(kidId, job);

  // Approved material: its words and tasks move along (they know the material by its id).
  if (approved && (moving || change.topics)) {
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
  if (moveTo) await moveMaterialNow(kidId, materialId, moveTo);
  // the topic it left: one rule for every way (topics.ts), told where the material went, so goals and steps follow
  if (oldTopic && oldTopic.id !== job.topicId) await dropIfEmpty(kidId, oldTopic.id, job.topicId);
  return view(entry, (await inbox(kidId)).find((j) => j.id === job.id) ?? job);
}

// Parents take material back: its words and tasks disappear from practising.
// Also for material whose job file is gone (it shows as failed): then the entry goes too, there is nothing to mark.
export function withdrawMaterial(kidId: string, materialId: string): Promise<void> {
  return locked(practiceLock(kidId), async () => {
    const list = await readKidFile(kidId, "material.json", []);
    const entry = list.find((e) => e.id === materialId);
    if (!entry) throw new KidError("Dieses Material gibt es nicht mehr. Lade die Seite neu.");
    await writeKidFile(kidId, "tasks.json", (await readKidFile(kidId, "tasks.json", [])).filter((t) => t.materialId !== materialId));
    await writeKidFile(kidId, "words.json", (await readKidFile(kidId, "words.json", [])).filter((w) => w.materialId !== materialId));
    const job = (await inbox(kidId)).find((j) => j.id === entry.jobId);
    if (!job) { await writeKidFile(kidId, "material.json", list.filter((e) => e.id !== materialId)); return; }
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
    // as in the inbox: the topic, else the one it will get on approval; tags are no topics
    const suggested = jobs.find((j) => j.id === e.jobId)?.suggestedTopic;
    const topic = canonicalTopic(topicList, e.topicId)?.name || (suggested ? suggested + " (neues Thema)" : "Allgemein");
    const done = tasks.filter((t) => t.materialId === e.id).map((t) => record[t.id]).filter(Boolean);
    const all = done.reduce((n, r) => n + r.all, 0);
    const item = {
      id: e.id, source: e.source, title: jobs.find((j) => j.id === e.jobId)?.title ?? (e.text?.slice(0, 40) || (e.files[0] && uploadedName(e.files[0])) || "Material"),
      created: e.created, status: e.status, words: e.words, tasks: e.tasks, topics: e.topics,
      goal: goals.find((g) => g.id === e.goalId)?.title, solveRate: all ? done.reduce((n, r) => n + r.right, 0) / all : null,
    };
    const topics = bySubject.get(subject) ?? new Map<string, object[]>();
    topics.set(topic, [...(topics.get(topic) ?? []), item]);
    bySubject.set(subject, topics);
  }
  return [...bySubject.entries()].map(([subject, topics]) => ({ subject, topics: [...topics.entries()].map(([topic, entries]) => ({ topic, entries })) }));
}
