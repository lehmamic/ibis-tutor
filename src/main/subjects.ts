// subjects.ts – Making and removing subjects (subjects.json).
//
// A subject is made in three ways: the parents tick it when adding a kid (index.ts), the kid adds one on
// the Fächer page, or approved material needs a new one (jobs.ts). It is removed in one way only: a
// subject that was made for material (fromMaterial) goes away when that material moved to another
// subject and nothing else uses it. Its topics go with it. So no id in a job, a word or a topic ever
// points to a subject that is gone.
//
// Everything here runs under the content lock (storage.practiceLock); the «…Now» functions expect the
// caller to hold it.

import { locked, practiceLock, readKidFile, recentSessions, writeKidFile } from "./storage.ts";
import { inbox } from "./jobs.ts";
import { SUBJECT_COLORS } from "../shared/subjectColors.ts";
import { sameName } from "../shared/topics.ts";
import type { Subject } from "../shared/types.ts";
import { KidError } from "./errors.ts";

const COLOR = /^#[0-9a-f]{6}$/i;

// A new id from the name: at most 20 characters with the number, like every subject id the app takes.
function newSubjectId(name: string, subjects: Subject[]): string {
  const base = name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 16) || "fach";
  let id = base;
  for (let n = 2; subjects.some((s) => s.id === id); n++) id = base + "-" + n;
  return id;
}

// The subject with this name, or a new one. No colour given: the next one of the palette.
export async function findOrMakeSubjectNow(kidId: string, input: { name: string; color?: string; book?: string }, fromMaterial: boolean): Promise<Subject> {
  const name = String(input.name ?? "").trim().slice(0, 30);
  if (!name) throw new KidError("Gib dem Fach einen Namen.");
  const subjects = await readKidFile(kidId, "subjects.json", []);
  const found = subjects.find((s) => sameName(s.name, name));
  if (found) return found;
  const colors = Object.values(SUBJECT_COLORS);
  const subject: Subject = {
    id: newSubjectId(name, subjects), name, color: input.color && COLOR.test(input.color) ? input.color : colors[subjects.length % colors.length],
    book: String(input.book ?? "").trim().slice(0, 60), level: 1, stumblingBlocks: [], material: 0, ...(fromMaterial ? { fromMaterial: true } : {}),
  };
  await writeKidFile(kidId, "subjects.json", [...subjects, subject]);
  return subject;
}

// The kid adds a subject on the Fächer page. A name that is there already is an error (the kid sees it).
export function addSubject(kidId: string, input: { name: string; color?: string; book?: string }): Promise<Subject> {
  return locked(practiceLock(kidId), async () => {
    const name = String(input.name ?? "").trim();
    if ((await readKidFile(kidId, "subjects.json", [])).some((s) => sameName(s.name, name))) throw new KidError(`Das Fach «${name}» gibt es schon.`);
    return findOrMakeSubjectNow(kidId, input, false);
  });
}

// The level after a practice (self practice or with Ibis): at most one step up or down at a time.
export async function setLevelNow(kidId: string, subjectId: string, level: number): Promise<void> {
  const subjects = await readKidFile(kidId, "subjects.json", []);
  const s = subjects.find((x) => x.id === subjectId);
  if (!s || !Number.isFinite(level)) return;
  const next = Math.min(5, Math.max(1, s.level - 1, Math.min(s.level + 1, Math.round(level))));
  if (next === s.level) return;
  s.level = next;
  await writeKidFile(kidId, "subjects.json", subjects);
}

// Approved material moved from one subject to another: the count and stumbling blocks move along (blocks that
// other material of the old subject gave too stay there). A subject made only for material (fromMaterial) is
// removed when nothing uses it any more, together with its topics.
export async function moveMaterialCountNow(kidId: string, fromId: string, toId: string, jobId: string, blocks: string[]): Promise<void> {
  const subjects = await readKidFile(kidId, "subjects.json", []);
  const from = subjects.find((s) => s.id === fromId);
  const to = subjects.find((s) => s.id === toId);
  if (to) {
    to.material = (to.material || 0) + 1;
    to.stumblingBlocks = [...new Set([...blocks, ...to.stumblingBlocks])].slice(0, 6);
  }
  if (!from) return writeKidFile(kidId, "subjects.json", subjects);
  from.material = Math.max(0, (from.material || 0) - 1);
  const jobs = await inbox(kidId);
  const stillGiven = new Set(jobs.filter((j) => j.id !== jobId && j.status === "approved" && j.subjectId === fromId).flatMap((j) => j.result?.stumblingBlocks ?? []));
  from.stumblingBlocks = from.stumblingBlocks.filter((b) => !blocks.includes(b) || stillGiven.has(b));
  const remove = from.fromMaterial && from.material === 0 && !(await usedNow(kidId, fromId, jobId));
  await writeKidFile(kidId, "subjects.json", remove ? subjects.filter((s) => s !== from) : subjects);
  if (remove) await writeKidFile(kidId, "topics.json", (await readKidFile(kidId, "topics.json", [])).filter((t) => t.subject !== fromId));
}

// Does anything still use the subject? Words, tasks, goals, plan steps, appointments, practice sessions,
// a job other than the one that moves away, or a topic the kid made or decided about (not one Ibis made).
async function usedNow(kidId: string, subjectId: string, movingJob: string): Promise<boolean> {
  const [words, tasks, goals, plan, appointments, topics, jobs, sessions] = await Promise.all([
    readKidFile(kidId, "words.json", []), readKidFile(kidId, "tasks.json", []), readKidFile(kidId, "goals.json", []), readKidFile(kidId, "plan.json", []),
    readKidFile(kidId, "appointments.json", []), readKidFile(kidId, "topics.json", []), inbox(kidId), recentSessions(kidId, 10_000),
  ]);
  return [...words, ...tasks, ...goals, ...plan, ...appointments, ...sessions].some((x) => x.subject === subjectId)
    || jobs.some((j) => j.id !== movingJob && j.subjectId === subjectId)
    || topics.some((t) => t.subject === subjectId && !t.mergedInto && !t.fromMaterial);
}
