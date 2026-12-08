// jobs.ts – The tasks Claude Code does for Ibis Tutor.
//
// Each job is a small function: it tells Claude exactly what to do
// and checks the result before it goes into the app.

import fs from "node:fs/promises";
import path from "node:path";
import { FSYNC, kidExists, kidFolder, listKids, locked, practiceLock, readJson, recentSessions, sheetLock, writeJson, readKidFile, writeKidFile } from "./storage.ts";
import { TIME_LIMIT_MS, askClaude, jsonFromText, safeSvg } from "./claude.ts";
import { clean } from "./clean.ts";
import { pushEvent, readWorksheet, writeWorksheet } from "./learning.ts";
import { addEntryNow, type MaterialSource } from "./material.ts";
import { findOrMakeSubjectNow } from "./subjects.ts";
import { isAdults } from "./settings.ts";
import { isAdultProfile } from "./adultProfile.ts";
import { newSubjectName } from "../shared/newSubject.ts";
import { uploadedName } from "../shared/material.ts";
import { applyCheck, checkFailed, mergeCheck, readScan } from "./worksheetCheck.ts";
import { DEFAULT_TOPIC, cleanTopicName, dropIfEmpty, findOrMakeTopic, findTopic, readTopics, reopen } from "./topics.ts";
import { canonicalTopic, liveScope, liveTopics, sameTopic } from "../shared/topics.ts";
import type { AvatarAnswer, ClaudeAnswer, Job, MaterialContext, Profile, Subject, Task, Topic, Word } from "../shared/types.ts";
import { KidError, forKid } from "./errors.ts";

// ---------- 2. Draw an avatar ----------
export async function drawAvatar(description: string, folder: string): Promise<AvatarAnswer> {
  const instructions = "Du zeichnest Profilbilder für Kinder als SVG. Antworte NUR mit einem einzigen <svg>-Element, ohne Erklärung. " +
    'viewBox="0 0 160 160", einfache flache Formen, kräftige Farben, kein Text, keine Bilder, keine Skripte, keine Links. ' +
    "Zeichne keine Figuren aus Filmen, Animes, Comics oder Spielen nach, sondern eine eigene Figur im gewünschten Stil.";
  const result = await askClaude({ instructions, prompt: "Beschreibung: " + String(description).slice(0, 300), folder, tools: [] });
  if (!result.ok) return result;
  const svg = safeSvg(result.text);
  return svg ? { ok: true, svg } : { ok: false, error: "Das Bild von Claude war nicht in Ordnung." };
}

// ---------- 3. Read material and 4. make new exercises ----------
// Both are "jobs": a file in inbox/ that says what to do and how far it got. The job file is written
// BEFORE Claude starts. So if the app crashes or is closed in the middle, the job is still there
// with status "running", and resumeJobs() starts it again at the next start.

const MAX_ATTEMPTS = 3;           // a job that crashed the app three times is given up
const busy = new Set<string>();   // jobs running right now (never run the same job twice at once)

const jobFile = (kidId: string, jobId: string) => path.join(kidFolder(kidId), "inbox", jobId + ".json");

// Material (photos, PDFs or a text). Files uploaded together are one material: Claude reads them in one go and
// the parents approve them once. Nobody has to choose a subject first: Claude finds subject and topic. Uploaded
// from a subject or topic page (context), the material keeps that subject and topic.
// The result goes into the inbox. Only after the parents approve do words and tasks go into practising.
// Returns once the entry and its job are written; Claude works in the background.
export async function readMaterial(kidId: string, files: string[], notify: () => void, context?: MaterialContext): Promise<Job> {
  if (!files.length) throw new KidError("Wähl mindestens eine Datei.");
  return startMaterial(kidId, { source: "file", files }, notify, context);
}

export async function addMaterialText(kidId: string, text: string, notify: () => void, context?: MaterialContext): Promise<Job> {
  const t = String(text ?? "").trim();
  if (t.length < 10 || t.length > 4000) throw new KidError("Schreib zwischen 10 und 4000 Zeichen.");
  return startMaterial(kidId, { source: "text", text: t }, notify, context);
}

async function startMaterial(kidId: string, source: MaterialSource, notify: () => void, context?: MaterialContext): Promise<Job> {
  const job = await locked(practiceLock(kidId), async () => { // the entry and its job come together
    const given = await chosenPlace(kidId, context); // checked under the lock: a merge or a deletion comes before or after
    const id = newJobId();
    const entry = await addEntryNow(kidId, source, id);
    const files = entry.files;
    const drop = () => readKidFile(kidId, "material.json", []).then((list) => writeKidFile(kidId, "material.json", list.filter((e) => e.id !== entry.id)));
    const title = source.text ? source.text.slice(0, 40) : uploadedName(files[0]) + (files.length > 1 ? ` (+${files.length - 1})` : ""); // until Claude gives it a title
    const made: Job = { id, kind: "material", materialId: entry.id, file: "", ...(source.text ? { text: source.text } : {}), subjectId: "", subject: "",
      ...given, title, status: "running", created: entry.created };
    try { await saveJob(kidId, made); } catch (e) { await drop().catch(() => {}); throw e; } // no entry without its job (the upload removes its files)
    return made;
  });
  notify();
  runJob(kidId, job, notify).catch(() => {});
  return job;
}

// The subject (and topic) material is uploaded for, as the job keeps it. The topic's name stays as suggestion:
// if the topic is gone by the approval, it is made again (like a topic Claude found).
async function chosenPlace(kidId: string, context?: MaterialContext): Promise<Partial<Job>> {
  if (!context?.subjectId) return {};
  const subject = (await readKidFile(kidId, "subjects.json", [])).find((s) => s.id === context.subjectId);
  if (!subject) throw new KidError("Dieses Fach gibt es nicht mehr. Lade die Seite neu.");
  if (!context.topicId) return { subjectId: subject.id, subject: subject.name, chosen: "subject" };
  const topic = await findTopic(kidId, context.topicId); // a merged topic leads to the one that took over
  if (!topic || topic.subject !== subject.id) throw new KidError("Das Thema gibt es nicht mehr. Lade die Seite neu.");
  return { subjectId: subject.id, subject: subject.name, topicId: topic.id, suggestedTopic: topic.name, chosen: "topic" };
}

// Job files belong to the content lock (storage.ts): saveJob is for callers that hold it.
export const saveJob = (kidId: string, job: Job) => writeJson(jobFile(kidId, job.id), job);
const saveJobLocked = (kidId: string, job: Job) => locked(practiceLock(kidId), () => saveJob(kidId, job));

// Claude makes new exercises for one subject (or one topic of it), aimed at the kid's stumbling blocks. They go to the inbox, too.
// Always for one topic: exercises without a topic would land in no chapter (or in «Bisheriger Stoff»).
// Checked before the job starts, so the page hears about a topic that is gone.
export async function checkExercises(kidId: string, subjectId: string, topicId: string): Promise<{ subject: Subject; topic: Topic }> {
  const subject = (await readKidFile(kidId, "subjects.json", [])).find((s) => s.id === subjectId);
  if (!subject) throw new KidError("Fach nicht gefunden");
  const topic = await findTopic(kidId, topicId); // a merged topic leads to the one that took over
  if (!topic || topic.subject !== subject.id) throw new KidError("Das Thema gibt es nicht mehr. Lade die Seite neu.");
  return { subject, topic };
}

// Returns once the job file is written (checked and written under the practice lock, so a merge of the
// topic either comes before and the check fails, or after and sees the running job). Claude then works in the background.
export async function makeExercises(kidId: string, subjectId: string, notify: () => void, topicId: string): Promise<Job> {
  const job = await locked(practiceLock(kidId), async () => {
    const { subject, topic } = await checkExercises(kidId, subjectId, topicId);
    const made: Job = { id: newJobId(), kind: "exercises", file: "", subjectId, subject: subject.name, title: "Neue Übungen: " + topic.name,
      topicId: topic.id, status: "running", created: new Date().toISOString() };
    await saveJob(kidId, made);
    return made;
  });
  notify();
  runJob(kidId, job, notify).catch(() => {});
  return job;
}

// Two jobs started in the same millisecond must not get the same id.
let lastId = 0;
function newJobId(): string {
  lastId = Math.max(Date.now(), lastId + 1);
  return "job-" + lastId;
}

// Does the work of one job and saves the result. Safe to call again for the same job after a crash.
async function runJob(kidId: string, job: Job, notify: () => void): Promise<void> {
  if (busy.has(kidId + "/" + job.id)) return;
  busy.add(kidId + "/" + job.id);
  const kind = job.kind ?? (job.file || job.text ? "material" : "exercises"); // jobs from older versions have no kind
  try {
    job.attempts = (job.attempts || 0) + 1;
    job.status = "running";
    delete job.error;
    await saveJobLocked(kidId, job); // remember the attempt before Claude starts
    if (kind === "worksheet-check") return await runCheck(kidId, job);
    const pages = kind === "material" && !job.text ? await materialPages(kidId, await materialFiles(kidId, job)) : 1;
    const result = kind === "material" ? await materialAnswer(kidId, job, pages) : await exercisesAnswer(kidId, job);
    const data = result.ok ? jsonFromText(result.text) : null;
    if (data) {
      Object.assign(job, { status: "waiting", title: kind === "material" ? String(data.title || job.title).slice(0, 120) : job.title, result: clean(data, pages) });
      if (kind === "material") await recognise(kidId, job, data);
    } else Object.assign(job, { status: "failed", error: result.ok ? "Claude hat kein lesbares Ergebnis geliefert." : result.error });
  } catch (e) {
    // The inbox shows the error: only a message written for people (errors.ts), the rest goes to the log.
    if (!(e instanceof KidError)) console.error("[jobs]", job.id, e);
    Object.assign(job, { status: "failed", error: forKid(e) });
  } finally {
    // The job counts as busy until its result is saved (moving the data folder waits for that).
    try { await finishJob(kidId, job, kind, notify); } finally { busy.delete(kidId + "/" + job.id); }
  }
}

// Saves the result. A profile deleted while Claude was working stays deleted (no empty folder comes back).
async function finishJob(kidId: string, job: Job, kind: string, notify: () => void): Promise<void> {
  if (!(await kidExists(kidId))) return notify();
  // Under the practice lock, like every change of content: a merge or a move waits, or has already run.
  await locked(practiceLock(kidId), async () => {
    if (job.topicId) { // a topic merged meanwhile leads to the one that took over; one of another subject is dropped
      const topic = await findTopic(kidId, job.topicId);
      if (topic && topic.subject === job.subjectId) job.topicId = topic.id;
      else if (kind !== "exercises") delete job.topicId; // exercises are always for one topic: a retry fails again instead of making them for the whole subject
    }
    await saveJob(kidId, job);
  });
  // Adults approve their own material: it goes straight into practising (without a fitting subject, into a new one).
  const auto = kind !== "worksheet-check" && job.status === "waiting" && isAdults() && isAdultProfile(kidId); // a kid's material still waits for the parents
  const approved = auto && (await approveByItself(kidId, job));
  if (!approved && job.kind === "material" && job.status === "waiting") await pushEvent(kidId, `Material "${job.title}" was read (${job.subject || "no subject found"}${job.topics?.length ? ": " + job.topics.join(", ") : ""}, ${job.result?.tasks.length ?? 0} tasks). ${isAdults() ? "It could not be taken over yet." : "It waits for the parents' approval."}`);
  notify();
}

// Adults approve their own material. Material that still waits (the mode was "kids" before, or the app
// stopped between saving and approving) is approved now.
export async function approveWaiting(notify: () => void): Promise<number> {
  if (!isAdults()) return 0;
  let approved = 0;
  for (const kid of await listKids()) {
    if (!isAdultProfile(kid.id)) continue; // older profiles of the folder are not used in this mode
    for (const job of await inbox(kid.id)) {
      if (job.status !== "waiting" || job.kind === "worksheet-check") continue;
      if (await approveByItself(kid.id, job)) approved++;
    }
  }
  if (approved) notify();
  return approved;
}

// Approves material for adults. Without a fitting subject it gets a new one: the name Claude suggested,
// else its first topic (decide uses it only then). Returns false when that did not work (the job keeps
// waiting, the next start tries again). No colour: decide picks the next one, under its lock.
async function approveByItself(kidId: string, job: Job): Promise<boolean> {
  return decide(kidId, job.id, true, { name: newSubjectName(job), color: "" }).then((changed) => changed, (e) => { console.error("[jobs] auto approve failed", e); return false; });
}

// How many jobs Claude is working on right now. Moving the data folder waits until there are none.
export const busyJobs = (): number => busy.size;

// What Claude found out about the material: subject (one of the kid's), topics, the goal it fits.
// What a person chose (job.chosen: uploaded from a subject or topic page, or corrected) stays as it is.
async function recognise(kidId: string, job: Job, data: Record<string, unknown>): Promise<void> {
  const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
  const keepSubject = !!job.chosen && !!(job.subjectId || job.suggestedSubject); // a chosen new name (or a deleted subject's name) stays as the suggestion
  const keepTopic = keepSubject && job.chosen === "topic" && !!(job.topicId || job.suggestedTopic);
  const subject = keepSubject ? subjects.find((s) => s.id === job.subjectId) : subjects.find((s) => s.id === data.subject);
  job.topics = (Array.isArray(data.topics) ? data.topics : []).map((t) => String(t).trim().slice(0, 60)).filter(Boolean).slice(0, 8);
  if (!keepSubject) {
    job.subjectId = subject?.id ?? "";
    job.subject = subject?.name ?? "";
    const suggested = typeof data.suggestedSubject === "string" ? data.suggestedSubject.trim().slice(0, 30) : "";
    if (!subject && suggested) job.suggestedSubject = suggested; else delete job.suggestedSubject;
  }
  const goals = await readKidFile(kidId, "goals.json", []);
  const goal = goals.find((g) => g.id === data.goalId && g.status === "active" && (!subject || g.subject === subject.id));
  if (goal) job.goalId = goal.id; else delete job.goalId;
  if (keepTopic) return;
  // The topic: one of the subject's topics (by id, or by the name Claude suggested), or the name of a new
  // one (made when the material is approved).
  const topics = liveTopics(await readTopics(kidId)).filter((t) => t.subject === subject?.id);
  const name = cleanTopicName(typeof data.suggestedTopic === "string" ? data.suggestedTopic : ""); // never a tag: tags are smaller than a topic
  const byId = canonicalTopic(await readTopics(kidId), typeof data.topic === "string" ? data.topic : undefined);
  const topic = (byId?.subject === subject?.id ? byId : undefined) // an id of another subject does not count
    ?? topics.find((t) => name && t.name.localeCompare(name, "de", { sensitivity: "base" }) === 0);
  if (topic && topic.subject === subject?.id) { job.topicId = topic.id; job.suggestedTopic = topic.name; } // the name stays: if the topic is gone by the approval, it is made again
  else {
    delete job.topicId;
    if (name) job.suggestedTopic = name; else delete job.suggestedTopic;
  }
}

// ---------- 5. Check a worksheet that came back as a photo ----------
const SCAN = /\.(jpe?g|png|heic|pdf)$/i;

export async function returnWorksheet(kidId: string, sheetId: string, file: { name: string; bytes: ArrayBuffer }, notify: () => void): Promise<Job> {
  const ext = (SCAN.exec(String(file.name))?.[1] || "").toLowerCase();
  if (!ext) throw new KidError("Nur Fotos (JPG, PNG, HEIC) oder PDF.");
  const sheet = await locked(sheetLock(kidId, sheetId), async () => { // a double click gives the sheet back only once
    const sheet = await readWorksheet(kidId, sheetId);
    if (!sheet) throw new KidError("Dieses Arbeitsblatt gibt es nicht.");
    if (sheet.status !== "created") throw new KidError(sheet.status === "checked" ? "Dieses Blatt ist schon geprüft." : "Ibis prüft dieses Blatt gerade.");
    sheet.scan = sheet.id + "-scan." + ext;
    sheet.status = "returned";
    await fs.writeFile(path.join(kidFolder(kidId), "worksheets", sheet.scan), Buffer.from(file.bytes), { flush: FSYNC });
    await writeWorksheet(kidId, sheet);
    return sheet;
  });
  const job: Job = { id: newJobId(), kind: "worksheet-check", worksheetId: sheet.id, file: sheet.scan!, subjectId: sheet.subject, subject: sheet.subject, title: "Blatt " + sheet.code, status: "running", created: new Date().toISOString() };
  await saveJobLocked(kidId, job);
  notify();
  runJob(kidId, job, notify).catch(() => {});
  return job;
}

async function runCheck(kidId: string, job: Job): Promise<void> {
  const sheet = job.worksheetId ? await readWorksheet(kidId, job.worksheetId) : null;
  if (!sheet) throw new KidError("Das Arbeitsblatt gibt es nicht mehr.");
  const gone = () => kidExists(kidId).then((there) => !there);
  if (sheet.status === "checked") { job.status = "approved"; return; } // already done (e.g. checked before a crash)
  let items;
  try {
    const result = await readScan(kidId, sheet);
    const data = result.ok ? jsonFromText(result.text) : null;
    if (!data) throw new KidError(result.ok ? "Claude konnte das Foto nicht lesen." : result.error); // shown in the inbox like a failed material job
    items = mergeCheck(sheet, data);
  } catch (e) {
    if (!(await gone())) await checkFailed(kidId, sheet.id, e instanceof Error ? e.message : String(e)); // the kid can give the sheet back again
    throw e;
  }
  if (await gone()) throw new KidError("Das Profil wurde gelöscht."); // a deleted profile stays deleted
  const counted = await locked(sheetLock(kidId, sheet.id), async () => { // read again: the sheet may have changed while Claude read the photo
    const now = await readWorksheet(kidId, sheet.id);
    return now && now.status !== "checked" ? applyCheck(kidId, now, items!) : null;
  });
  if (!counted) { job.status = "approved"; return; }
  const { right, total, unsure } = counted;
  Object.assign(job, { status: "approved", title: `Blatt ${sheet.code}: ${right} von ${total} richtig${unsure ? `, ${unsure} unklar` : ""}` });
}

// pages: how many pages Claude reads (a PDF can have many): its time and how many words and tasks it may bring.
async function materialAnswer(kidId: string, job: Job, pages: number): Promise<ClaudeAnswer> {
  const folder = kidFolder(kidId);
  const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
  const goals = (await readKidFile(kidId, "goals.json", [])).filter((g) => g.status === "active");
  const all = await readTopics(kidId);
  const topics = liveTopics(all); // merged topics are only pointers: Claude never sees them
  const context = JSON.stringify({ subjects: subjects.map((s) => ({ id: s.id, name: s.name })),
    topics: topics.map((t) => ({ id: t.id, subject: t.subject, name: t.name, ...(t.status === "done" ? { done: true } : {}) })), goals: goals.map((g) => ({ id: g.id, title: g.title, subject: g.subject, date: g.targetDate,
      // the goal's topics decide (ids as in topics); an older goal has only free notes
      // resolved on all topics, so a merged id leads on to the topic it went into
      ...(g.topicIds?.length && liveScope(all, g.topicIds).length ? { topicIds: liveScope(all, g.topicIds) } : { notes: g.topics }) })) });
  const instructions = "You help in a learning app for a Swiss primary school kid. Use the skill «ibis:material». " +
    "Find the subject (one of the kid's subjects), the topic (one of the subject's topics, or a name for a new one), the tags and the learning goal the material fits, and make words and exercises. Answer with JSON only, in the format of the skill. " +
    "Never copy names, addresses, e-mails or other private details of the kid or the family.";
  const prompt = `${context}${chosenText(job)}\n\n`;
  if (job.text) return askClaude({ instructions, prompt: `${prompt}Material as text (typed by the kid or the parents):\n${job.text}`, folder, tools: ["Skill"] });
  const files = await materialFiles(kidId, job);
  for (const file of files) {
    try { await fs.access(path.join(folder, "material", file)); } catch { throw new KidError(files.length > 1 ? "Eine der Dateien ist nicht mehr da. Lade das Material bitte nochmals hoch." : "Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch."); }
  }
  const list = files.map((f) => "material/" + f).join("\n");
  return askClaude({ instructions, prompt: files.length > 1 ? `${prompt}Files (uploaded together: one material, read all of them and give one answer):\n${list}` : `${prompt}File: ${list}`,
    folder, tools: ["Read", "Skill"], timeLimitMs: materialTime(pages) });
}

// Claude reads every page and writes the words and exercises of all of them: each more page gets more time.
export const PAGE_TIME_MS = 90_000;
export const MAX_PAGES = 40; // counted at most (time and limits): more is no school material any more
export const materialTime = (pages: number): number => TIME_LIMIT_MS + (Math.min(MAX_PAGES, Math.max(1, pages)) - 1) * PAGE_TIME_MS;

// How many pages the files of a material have: a photo is one page, a PDF as many as it has.
async function materialPages(kidId: string, files: string[]): Promise<number> {
  let pages = 0;
  for (const f of files) pages += /\.pdf$/i.test(f) ? pdfPages(await fs.readFile(path.join(kidFolder(kidId), "material", f)).catch(() => Buffer.alloc(0))) : 1;
  return Math.min(MAX_PAGES, Math.max(1, pages));
}

// The pages of a PDF, to give Claude enough time and room:
//  1. the page tree says it ("/Type /Pages … /Count 12"; the biggest count is the root): sure, also in a
//     linearized or changed PDF, as long as the tree is readable text;
//  2. a plain PDF (no object streams "/ObjStm", no later update "/Prev"): its page objects ("/Type /Page");
//  3. else a guess (GUESSED_PAGES): enough for a chapter, without keeping a stuck job running for an hour.
export const GUESSED_PAGES = 10;
export function pdfPages(pdf: Buffer): number {
  const text = pdf.toString("latin1");
  const trees = [...text.matchAll(/<<(?:(?!>>)[\s\S])*?\/Type\s*\/Pages\b(?:(?!>>)[\s\S])*?>>/g)].map((m) => Number(/\/Count\s+(\d+)/.exec(m[0])?.[1] ?? 0));
  const tree = Math.max(0, ...trees);
  const plain = /\/ObjStm\b|\/Prev\s+\d/.test(text) ? 0 : (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  return Math.min(MAX_PAGES, Math.max(1, tree || plain || GUESSED_PAGES));
}

// The files of a material job: in its entry in material.json; a job from before entries existed has its own file.
async function materialFiles(kidId: string, job: Job): Promise<string[]> {
  const entry = job.materialId ? (await readKidFile(kidId, "material.json", [])).find((e) => e.id === job.materialId) : undefined;
  const files = (entry?.files.length ? entry.files : job.file ? [job.file] : []).map((f) => path.basename(f));
  if (!files.length) throw new KidError("Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch.");
  return files;
}

// What a person chose, for Claude: keep it, find only the rest.
function chosenText(job: Job): string {
  if (!job.chosen || !(job.subjectId || job.suggestedSubject)) return "";
  const subject = job.subjectId ? `subject «${job.subject}» (${job.subjectId})` : `a new subject «${job.suggestedSubject}»`;
  const topic = job.chosen !== "topic" ? "" : job.topicId ? ` and the topic ${job.topicId}` : job.suggestedTopic ? ` and a new topic «${job.suggestedTopic}»` : "";
  return `\n\nThe kid chose this for the ${subject}${topic}. Use ${topic ? "them" : "it"} as they are; find only the rest.`;
}

async function exercisesAnswer(kidId: string, job: Job): Promise<ClaudeAnswer> {
  const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
  const subject = subjects.find((s) => s.id === job.subjectId);
  if (!subject) throw new KidError("Das Fach gibt es nicht mehr.");
  const profile = await readKidFile(kidId, "profile.json", {} as Profile);
  const all = await readTopics(kidId);
  const topic = canonicalTopic(all, job.topicId); // a merged topic leads to the one that took over
  if (job.topicId && !topic) throw new KidError("Das Thema gibt es nicht mehr.");
  const fits = (x: { subject: string; topicId?: string }) => x.subject === subject.id && (!topic || sameTopic(all, x.topicId, topic.id));
  const words = (await readKidFile(kidId, "words.json", [])).filter(fits).slice(0, 60);
  const tasks = (await readKidFile(kidId, "tasks.json", [])).filter(fits).slice(0, 20);
  const blocks = topic ? await topicBlocks(kidId, subject, topic.id, all) : subject.stumblingBlocks;
  const instructions = "You make exercises for a learning app (Swiss primary school). Use the skill «ibis:material» for the JSON format. " +
    `The kid is ${profile.age || 11} years old. Make 15 new, varied exercises with levels 1 to 5, ` +
    "above all on the stumbling blocks. Stay with the content of the words and earlier tasks" + (topic ? ` and only with the topic «${topic.name}»` : "") +
    ". Everything the kid reads is German (Swiss spelling, ss). Answer with JSON only (kind = \"exercises\").";
  const prompt = JSON.stringify({ subject: subject.name, ...(topic ? { topic: topic.name } : {}), stumblingBlocks: blocks, words: words.map((w) => [w.question, w.answer]), earlierTasks: tasks.map((t) => t.question) });
  return askClaude({ instructions, prompt, folder: kidFolder(kidId), tools: ["Skill"] });
}

// The stumbling blocks of one topic: from its approved material (still current in the subject) and the
// mistakes in recent sessions on its tasks and words. New exercises for a topic aim only at these.
async function topicBlocks(kidId: string, subject: Subject, topicId: string, topics: Topic[]): Promise<string[]> {
  const [tasks, words, sessions] = await Promise.all([readKidFile(kidId, "tasks.json", []), readKidFile(kidId, "words.json", []), recentSessions(kidId, 30)]);
  const inTopic = (id?: string) => sameTopic(topics, id, topicId);
  const fromMaterial = (await inbox(kidId)).filter((j) => j.status === "approved" && inTopic(j.topicId))
    .flatMap((j) => j.result?.stumblingBlocks ?? []).filter((b) => subject.stumblingBlocks.includes(b));
  const ids = new Set([...tasks, ...words].filter((x) => inTopic(x.topicId)).map((x) => x.id));
  const fromPractice = sessions.flatMap((s) => s.tasks).filter((x) => !x.correct && x.tag && ids.has(x.taskId ?? x.wordId ?? "")).map((x) => x.tag!);
  return [...new Set([...fromMaterial, ...fromPractice])].slice(0, 6);
}

// At start: every job that was still "running" was interrupted (crash, app closed). Start it again.
// After MAX_ATTEMPTS tries it is marked as failed, so a job that crashes the app cannot do it forever.
export async function resumeJobs(notify: (kidId: string) => void): Promise<number> {
  let resumed = 0;
  for (const kid of await listKids()) {
    for (const job of await inbox(kid.id)) {
      if (job.status !== "running") continue;
      if ((job.attempts || 0) >= MAX_ATTEMPTS) {
        Object.assign(job, { status: "failed", error: "Das hat mehrmals nicht geklappt. Versuch es später nochmals." });
        await saveJobLocked(kid.id, job);
        notify(kid.id);
        continue;
      }
      resumed++;
      runJob(kid.id, job, () => notify(kid.id)).catch(() => {});
    }
  }
  return resumed;
}

// "Nochmals versuchen" for a failed job.
export async function retryJob(kidId: string, jobId: string, notify: () => void): Promise<void> {
  const job = await readJob(kidId, jobId);
  if (!job || job.status !== "failed") return;
  job.attempts = 0;
  await runJob(kidId, job, notify);
}

// Every job is read through here (inbox, readJob): a broken file is left out, and a job that still waits for
// its decision while its subject is not there (a hand edit, an older version) counts as one without a
// subject: the old name becomes the suggestion, so the parents give it one again. Like shared/normalize.ts
// for the kid files: checked once when read, never again where the job is used.
function normalizeJob(job: unknown, subjects: string[]): Job | null {
  const j = job as Job | null;
  if (!j || typeof j !== "object" || typeof j.id !== "string" || typeof j.created !== "string") return null;
  j.subjectId = typeof j.subjectId === "string" ? j.subjectId : "";
  j.subject = typeof j.subject === "string" ? j.subject : "";
  if (j.subjectId && !subjects.includes(j.subjectId) && j.status !== "approved" && j.status !== "rejected" && j.kind !== "worksheet-check") {
    if (j.subject) j.suggestedSubject = j.subject;
    j.subjectId = ""; j.subject = ""; delete j.topicId;
  }
  return j;
}
const subjectIds = async (kidId: string) => (await readKidFile(kidId, "subjects.json", [])).map((s) => s.id);

export async function readJob(kidId: string, jobId: string): Promise<Job | null> {
  if (!/^job-\d+$/.test(jobId)) throw new KidError("Diesen Auftrag gibt es nicht.");
  return normalizeJob(await readJson<unknown>(jobFile(kidId, jobId), null), await subjectIds(kidId));
}

export async function inbox(kidId: string): Promise<Job[]> {
  const folder = path.join(kidFolder(kidId), "inbox");
  let names: string[] = [];
  try { names = (await fs.readdir(folder)).filter((n) => n.endsWith(".json")); } catch { return []; }
  const subjects = await subjectIds(kidId);
  const list = await Promise.all(names.map(async (n) => normalizeJob(await readJson<unknown>(path.join(folder, n), null), subjects)));
  return list.filter((j): j is Job => j !== null).sort((a, b) => b.created.localeCompare(a.created));
}

// Parents approve or reject. On approval, words and tasks go into practising, stumbling blocks into the subject.
// Material without a fitting subject needs a new subject from the parents (newSubject).
// One decision at a time per kid: two at once (approving by itself while the app starts) would both read the
// old subjects, words and tasks and lose one change, or take the same material over twice.
// Returns false when there was nothing to decide (the job did not wait any more).
export function decide(kidId: string, jobId: string, approve: boolean, newSubject?: { name: string; color: string }): Promise<boolean> {
  return locked(practiceLock(kidId), () => decideNow(kidId, jobId, approve, newSubject));
}
async function decideNow(kidId: string, jobId: string, approve: boolean, newSubject?: { name: string; color: string }): Promise<boolean> {
  if (!(await kidExists(kidId))) throw new KidError("Kind nicht gefunden");
  const job = await readJob(kidId, jobId);
  if (!job || job.status !== "waiting") return false;
  if (approve && !job.subjectId) { // Claude found no fitting subject: the parents (or the adults' approval) give one
    if (!newSubject?.name?.trim()) throw new KidError("Dieses Material braucht ein Fach: Gib ihm einen Namen.");
    const subject = await findOrMakeSubjectNow(kidId, newSubject, true); // a subject with this name is used
    job.subjectId = subject.id;
    job.subject = subject.name;
  }
  if (approve) await resolveTopic(kidId, job);
  job.status = approve ? "approved" : "rejected";
  if (approve && job.result) {
    await addToPractice(kidId, job, job.result);
    await pushEvent(kidId, `${isAdults() ? "The learner approved" : "The parents approved"} material "${job.title}" (${job.subject}): ${job.result.tasks.length} tasks and ${job.result.words.length} words can be practised now.`);
    const hint = await goalHint(kidId, job); // its own event: an event holds 300 characters
    if (hint) await pushEvent(kidId, hint);
  }
  await saveJob(kidId, job); // we hold the content lock
  if (!approve) await dropIfEmpty(kidId, job.topicId); // rejected: the topic it waited in may be empty now (topics.ts)
  return true;
}

// Material made for a goal whose topics do not include the material's topic: the goal does not practise it.
// Nothing is linked by itself (the kid decides what a goal is about); Ibis hears it and can ask the kid.
async function goalHint(kidId: string, job: Job): Promise<string> {
  const goal = job.goalId ? (await readKidFile(kidId, "goals.json", [])).find((g) => g.id === job.goalId && g.status === "active") : undefined;
  const topics = await readTopics(kidId);
  const topic = canonicalTopic(topics, job.topicId);
  if (!goal?.topicIds?.length || !topic || goal.topicIds.some((id) => sameTopic(topics, id, topic.id))) return "";
  // the action first, names cut short: an event holds 300 characters
  return `Ask the kid whether goal ${goal.id} should practise topic ${topic.id} ("${topic.name.slice(0, 40)}") too (update_goal topicIds): material "${job.title.slice(0, 40)}" is for the goal, but its topic is not one of the goal's topics.`;
}

// Approved material always has a topic: the one Claude found, else the topic it suggested (made now when
// the subject has none with that name), else DEFAULT_TOPIC (like everything from
// before topics existed: older material, and exercises for a whole subject that still wait).
async function resolveTopic(kidId: string, job: Job): Promise<void> {
  const topics = await readTopics(kidId);
  const found = canonicalTopic(topics, job.topicId); // a merged topic leads to the one that took over
  if (found && found.subject === job.subjectId) {
    job.topicId = found.id;
    delete job.suggestedTopic;
    await reopen(kidId, topics, found); // new material: a closed topic is current again
    return;
  }
  const topic = await findOrMakeTopic(kidId, job.subjectId, job.suggestedTopic || DEFAULT_TOPIC, true);
  job.topicId = topic.id;
  delete job.suggestedTopic;
}

// Words and tasks go into practising, stumbling blocks into the subject.
// Each file is checked on its own: after a half saved approval (the app stopped in between, the job still
// waits) a second one adds only what is missing. Every word and task knows the job it came from (jobId;
// older ones got it in migration v5), so nothing is ever found by its title.
async function addToPractice(kidId: string, job: Job, result: NonNullable<Job["result"]>): Promise<void> {
  const stamp = Date.now().toString(36);
  const source = job.title; // only shown
  const origin = { jobId: job.id, ...(job.materialId ? { materialId: job.materialId } : {}), ...(job.topicId ? { topicId: job.topicId } : {}) };
  const fromThis = (x: { jobId?: string }) => x.jobId === job.id;
  const words: Word[] = await readKidFile(kidId, "words.json", []);
  const addWords = !words.some(fromThis);
  if (addWords && result.words.length) {
    result.words.forEach((w, i) => words.push({ id: `w-${stamp}-${i}`, subject: job.subjectId, question: w.question, answer: w.answer, source,
      ...(job.topics?.[0] ? { topic: job.topics[0] } : {}), ...origin }));
    await writeKidFile(kidId, "words.json", words);
  }
  const tasks: Task[] = await readKidFile(kidId, "tasks.json", []);
  const addTasks = !tasks.some(fromThis);
  if (addTasks && result.tasks.length) {
    result.tasks.forEach((t, i) => tasks.push({ ...t, id: `t-${stamp}-${i}`, subject: job.subjectId, source, ...origin }));
    await writeKidFile(kidId, "tasks.json", tasks);
  }
  // The subject counts the material once: when some of its words or tasks came in just now (a half saved
  // approval stopped before the subject was written), or when it has none at all.
  const addedNow = (addWords && result.words.length > 0) || (addTasks && result.tasks.length > 0) || (!result.words.length && !result.tasks.length);
  const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
  const s = subjects.find((x) => x.id === job.subjectId);
  if (s && addedNow) {
    s.material = (s.material || 0) + 1;
    s.stumblingBlocks = [...new Set([...result.stumblingBlocks, ...s.stumblingBlocks])].slice(0, 6);
    await writeKidFile(kidId, "subjects.json", subjects);
  }
}
