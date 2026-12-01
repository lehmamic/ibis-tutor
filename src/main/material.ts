// material.ts – The list of all material (material.json): photos, PDFs and texts, and what became of them.
//
// You do not choose a subject before uploading: Claude finds subject and topics (see jobs.ts).
// The kid can correct that while it waits for approval, the parents any time.
// The parents' overview groups the material by subject → topic → goal and shows how well the kid
// solves the tasks made from it.

import { locked as lockedKey, practiceLock, readKidFile, recentSessions, writeKidFile } from "./storage.ts";
// Every write to material.json runs under the kid's practice lock, like all other changes of content
// (approving, correcting, moving, merging topics): so no two writers ever lose a change.
import { newId } from "./learning.ts";
import { inbox, saveJob } from "./jobs.ts";
import { DEFAULT_TOPIC, dropIfEmpty, findOrMakeTopic, findTopic, readTopics } from "./topics.ts";
import { canonicalTopic } from "../shared/topics.ts";
import type { Job, MaterialEntry } from "../shared/types.ts";

const locked = <T>(kidId: string, work: () => Promise<T>): Promise<T> => lockedKey(practiceLock(kidId), work);
const text = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

export function addEntry(kidId: string, source: { source: "file" | "text"; file?: string; text?: string }, jobId: string): Promise<MaterialEntry> {
  return locked(kidId, async () => {
    const list = await readKidFile(kidId, "material.json", []);
    const entry: MaterialEntry = { id: newId("m"), source: source.source, ...(source.file ? { file: source.file } : {}), ...(source.text ? { text: text(source.text, 4000) } : {}),
      subject: null, topics: [], jobId, status: "running", words: 0, tasks: 0, created: new Date().toISOString() };
    await writeKidFile(kidId, "material.json", [...list, entry]);
    return entry;
  });
}

// After a job changed (read, approved, rejected …), its entry shows the same.
// Takes the practice lock: never call it while holding that lock (it is not re-entrant), use updateFromJobNow there.
export function updateFromJob(kidId: string, job: Job): Promise<void> {
  return locked(kidId, () => updateFromJobNow(kidId, job));
}
// The same, for callers that hold the practice lock already.
export async function updateFromJobNow(kidId: string, job: Job): Promise<void> {
  {
    const list = await readKidFile(kidId, "material.json", []);
    const entry = list.find((e) => e.jobId === job.id);
    if (!entry) return;
    Object.assign(entry, {
      subject: job.subjectId || null, topics: job.topics || entry.topics, status: job.status,
      words: job.result?.words.length ?? 0, tasks: job.result?.tasks.length ?? 0,
    });
    if (job.goalId) entry.goalId = job.goalId; else delete entry.goalId;
    // An approved job from before topics has no topicId: its entry keeps the topic migration v5 gave it.
    if (job.topicId) entry.topicId = job.topicId; else if (job.status !== "approved") delete entry.topicId;
    await writeKidFile(kidId, "material.json", list);
  }
}

// Material from older versions (only in the inbox) gets its entry. Safe to run again and again.
export function syncMaterialIndex(kidId: string): Promise<number> {
  return locked(kidId, async () => {
    const list = await readKidFile(kidId, "material.json", []);
    const [tasks, words, subjects] = await Promise.all([readKidFile(kidId, "tasks.json", []), readKidFile(kidId, "words.json", []), readKidFile(kidId, "subjects.json", [])]);
    let made = 0;
    for (const job of await inbox(kidId)) {
      if ((job.kind ?? (job.file ? "material" : "exercises")) !== "material" || list.some((e) => e.jobId === job.id)) continue;
      // Approved older material goes where its words and tasks already are (migration v5 tagged them),
      // else to the subject's «Bisheriger Stoff».
      const ownItem = job.status === "approved" && job.subjectId ? [...tasks, ...words].find((x) => x.subject === job.subjectId && x.source === job.title && x.topicId) : undefined;
      const subjectThere = !!job.subjectId && subjects.some((s) => s.id === job.subjectId); // never a topic for a deleted subject
      const topic = job.status === "approved" && subjectThere
        ? (await findTopic(kidId, job.topicId)) ?? (await findTopic(kidId, ownItem?.topicId)) ?? (await findOrMakeTopic(kidId, job.subjectId, DEFAULT_TOPIC)) : undefined;
      list.push({
        id: newId("m"), source: job.text ? "text" : "file", ...(job.file ? { file: job.file } : {}), ...(job.text ? { text: job.text } : {}),
        subject: job.subjectId || null, ...(topic ? { topicId: topic.id } : {}), topics: job.topics || [], ...(job.goalId ? { goalId: job.goalId } : {}), jobId: job.id, status: job.status,
        words: job.result?.words.length ?? 0, tasks: job.result?.tasks.length ?? 0, created: job.created,
      });
      made++;
    }
    if (made) await writeKidFile(kidId, "material.json", list);
    return made;
  });
}

// Correct subject, topics or goal. The kid may do it while the material waits; the parents always.
// Runs under the practice lock: approving at the same time would rewrite the same files.
export function correctMaterial(kidId: string, materialId: string, change: { subject?: string; topics?: string[]; goalId?: string }, parents: boolean): Promise<MaterialEntry> {
  return lockedKey(practiceLock(kidId), () => correctNow(kidId, materialId, change, parents));
}
async function correctNow(kidId: string, materialId: string, change: { subject?: string; topics?: string[]; goalId?: string }, parents: boolean): Promise<MaterialEntry> {
  const list = await readKidFile(kidId, "material.json", []);
  const entry = list.find((e) => e.id === materialId);
  if (!entry) throw new Error("Unknown material");
  if (entry.status === "running") throw new Error("Ibis is still reading this material. Try again in a moment.");
  if (!parents && !["waiting", "failed"].includes(entry.status)) throw new Error("Only the parents can change approved material.");
  const subjects = await readKidFile(kidId, "subjects.json", []);
  const subject = change.subject !== undefined ? subjects.find((s) => s.id === change.subject) : undefined;
  if (change.subject !== undefined && !subject) throw new Error("Unknown subject");
  const goals = await readKidFile(kidId, "goals.json", []);
  if (change.goalId && !goals.some((g) => g.id === change.goalId)) throw new Error("Unknown goal");
  const job = (await inbox(kidId)).find((j) => j.id === entry.jobId);
  const before = job?.subjectId || entry.subject; // the subject the material had
  // Another subject: the topic goes along by its name (the new subject gets a topic with that name).
  const moving = !!subject && !!before && before !== subject.id;
  const oldTopic = await findTopic(kidId, job?.topicId || entry.topicId);
  let topicId: string | undefined;
  if (moving && entry.status === "approved") topicId = (await findOrMakeTopic(kidId, subject!.id, oldTopic?.name || DEFAULT_TOPIC, true)).id;
  if (job) {
    if (subject) { job.subjectId = subject.id; job.subject = subject.name; }
    if (topicId) job.topicId = topicId;
    else if (moving) { delete job.topicId; if (oldTopic) job.suggestedTopic = oldTopic.name; } // waiting: the topic is made on approval
    if (change.topics) job.topics = change.topics.map((t) => text(t, 60)).filter(Boolean).slice(0, 8);
    if (change.goalId !== undefined) { if (change.goalId) job.goalId = change.goalId; else delete job.goalId; }
    await saveJob(kidId, job);
    await updateFromJobNow(kidId, job);
  } else if (subject || topicId) {
    // Older material without its job: the entry itself follows (updateFromJob only works with a job).
    const now = await readKidFile(kidId, "material.json", []);
    const e = now.find((x) => x.id === materialId);
    if (e) {
      if (subject) e.subject = subject.id;
      if (topicId) e.topicId = topicId; else if (moving) delete e.topicId;
      await writeKidFile(kidId, "material.json", now);
    }
  }
  // Approved material: its tasks and words move along (older ones known only by a unique job title, like in moveMaterial).
  if (entry.status === "approved" && (subject || change.topics)) {
    const jobs = await inbox(kidId);
    const unique = !!job?.title && jobs.filter((j) => j.title === job.title && (j.id === job.id || j.subjectId === before)).length === 1; // the job itself has the new subject already
    const own = (x: { materialId?: string; source?: string; subject?: string }) => x.materialId === materialId || (unique && !x.materialId && x.source === job!.title && x.subject === before);
    const tasks = await readKidFile(kidId, "tasks.json", []);
    for (const t of tasks) if (own(t) && subject) { t.subject = subject.id; if (topicId) t.topicId = topicId; }
    await writeKidFile(kidId, "tasks.json", tasks);
    const words = await readKidFile(kidId, "words.json", []);
    for (const w of words) if (own(w)) { if (subject) { w.subject = subject.id; if (topicId) w.topicId = topicId; } if (change.topics?.[0]) w.topic = text(change.topics[0], 60); }
    await writeKidFile(kidId, "words.json", words);
    if (subject && before && before !== subject.id) await moveSubjectCount(kidId, before, subject.id, job?.id ?? "", job?.result?.stumblingBlocks ?? [], words, tasks);
  }
  if (moving) await dropIfEmpty(kidId, oldTopic?.id); // a topic Ibis made for it in the wrong subject goes away
  return (await readKidFile(kidId, "material.json", [])).find((e) => e.id === materialId)!;
}

// Approved material moved to another subject: the count and stumbling blocks move along (blocks that other
// material of the old subject gave too stay there). A subject that was made only for this material
// (fromMaterial) is removed when nothing uses it any more: no words, tasks, goals, plan steps, appointments,
// other material, inbox jobs or practice sessions.
async function moveSubjectCount(kidId: string, fromId: string, toId: string, jobId: string, blocks: string[], words: { subject: string }[], tasks: { subject: string }[]): Promise<void> {
  const subjects = await readKidFile(kidId, "subjects.json", []);
  const from = subjects.find((s) => s.id === fromId);
  const to = subjects.find((s) => s.id === toId);
  if (to) {
    to.material = (to.material || 0) + 1;
    to.stumblingBlocks = [...new Set([...blocks, ...to.stumblingBlocks])].slice(0, 6);
  }
  let keep = subjects;
  if (from) {
    from.material = Math.max(0, (from.material || 0) - 1);
    const [goals, plan, appointments, entries, jobs, sessions] = await Promise.all([
      readKidFile(kidId, "goals.json", []), readKidFile(kidId, "plan.json", []), readKidFile(kidId, "appointments.json", []),
      readKidFile(kidId, "material.json", []), inbox(kidId), recentSessions(kidId, 10_000),
    ]);
    const stillGiven = new Set(jobs.filter((j) => j.id !== jobId && j.status === "approved" && j.subjectId === fromId).flatMap((j) => j.result?.stumblingBlocks ?? []));
    from.stumblingBlocks = from.stumblingBlocks.filter((b) => !blocks.includes(b) || stillGiven.has(b));
    const used = [...words, ...tasks, ...goals, ...plan, ...appointments, ...entries, ...sessions].some((x) => x.subject === fromId)
      || jobs.some((j) => j.id !== jobId && j.subjectId === fromId);
    if (from.fromMaterial && from.material === 0 && !used) keep = subjects.filter((s) => s !== from);
  }
  await writeKidFile(kidId, "subjects.json", keep);
}

// Parents take material back: its words and tasks disappear from practising.
export function withdrawMaterial(kidId: string, materialId: string): Promise<void> {
  return lockedKey(practiceLock(kidId), () => withdrawNow(kidId, materialId));
}
async function withdrawNow(kidId: string, materialId: string): Promise<void> {
  const list = await readKidFile(kidId, "material.json", []);
  const entry = list.find((e) => e.id === materialId);
  if (!entry) throw new Error("Dieses Material gibt es nicht mehr.");
  await writeKidFile(kidId, "tasks.json", (await readKidFile(kidId, "tasks.json", [])).filter((t) => t.materialId !== materialId));
  await writeKidFile(kidId, "words.json", (await readKidFile(kidId, "words.json", [])).filter((w) => w.materialId !== materialId));
  const job = (await inbox(kidId)).find((j) => j.id === entry.jobId);
  if (job) { job.status = "rejected"; await saveJob(kidId, job); await updateFromJobNow(kidId, job); }
  else { entry.status = "rejected"; await writeKidFile(kidId, "material.json", list); } // under the practice lock: nobody wrote it meanwhile
  await dropIfEmpty(kidId, entry.topicId);
}

// For the parents: subject → topic → entries, each with how well the kid solves its tasks.
export async function materialOverview(kidId: string): Promise<object> {
  const [list, subjects, goals, tasks, sessions, jobs, topicList] = await Promise.all([
    readKidFile(kidId, "material.json", []), readKidFile(kidId, "subjects.json", []), readKidFile(kidId, "goals.json", []),
    readKidFile(kidId, "tasks.json", []), recentSessions(kidId, 200), inbox(kidId), readTopics(kidId),
  ]);
  const record: Record<string, { right: number; all: number }> = {};
  for (const s of sessions) for (const t of s.tasks) if (t.taskId) { const r = (record[t.taskId] ??= { right: 0, all: 0 }); r.all++; if (t.correct) r.right++; }
  const bySubject = new Map<string, Map<string, object[]>>();
  for (const e of list.slice().sort((a, b) => b.created.localeCompare(a.created))) {
    const subject = subjects.find((s) => s.id === e.subject)?.name ?? "Ohne Fach";
    const topic = canonicalTopic(topicList, e.topicId)?.name || e.topics[0] || "Allgemein";
    let ids = tasks.filter((t) => t.materialId === e.id).map((t) => t.id);
    if (!ids.length) { const title = jobs.find((j) => j.id === e.jobId)?.title; ids = tasks.filter((t) => title && t.source === title).map((t) => t.id); } // older material
    const done = ids.map((id) => record[id]).filter(Boolean);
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
