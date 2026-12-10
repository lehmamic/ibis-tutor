// JobRunner.ts – The work Claude Code does for Ibis Tutor in the background: read material, make new exercises,
// check a returned worksheet, draw an avatar. Each job tells Claude exactly what to do (prompts.ts), through
// IClaudeRunner, and checks the result before it goes into the app.
//
// A job is a file in inbox/ that says what to do and how far it got. The job file is written BEFORE Claude starts.
// So if the app crashes or is closed in the middle, the job is still there with status "running", and resumeJobs()
// starts it again at the next start (a job that crashed the app three times is given up). What happens with a
// result is decided elsewhere: the parents approve it (DecideJob), adults approve their own (approve, ApproveJob).
import fs from "node:fs/promises";
import path from "node:path";
import { FSYNC, kidExists, kidFolder, listKids, locked, practiceLock, readKidFile, recentSessions, sheetLock, writeKidFile } from "../persistence/storage.ts";
import { jsonFromText } from "../claude/claude.ts";
import { safeSvg } from "../../domain/svg.ts";
import { clean } from "../claude/clean.ts";
import { readWorksheet, writeWorksheet } from "../worksheets/JsonWorksheetRepository.ts";
import { eventLog } from "../events/JsonlEventLog.ts";
import { addEntryNow, type MaterialSource } from "../material/material.ts";
import { applyCheck, checkFailed, mergeCheck, readScan } from "../worksheets/worksheetCheck.ts";
import { cleanTopicName, findTopic, readTopics } from "../content/topics.ts";
import { KidError, messageFor } from "../../domain/KidError.ts";
import type { IAppMode } from "../../application/abstractions/IAppMode.ts";
import type { IJobs } from "../../application/abstractions/IJobs.ts";
import type { ClaudeReply, IClaudeRunner } from "../../application/abstractions/IClaudeRunner.ts";
import { uploadedName } from "../../../shared/contracts/material.ts";
import { canonicalTopic, liveScope, liveTopics, sameTopic } from "../../../shared/views/topics.ts";
import type { AvatarAnswer } from "../../../shared/views/setup.ts";
import type { Job } from "../../domain/material/types.ts";
import type { MaterialContext } from "../../../shared/contracts/inputs.ts";
import type { Profile, Subject } from "../../domain/kids/types.ts";
import type { Topic } from "../../../shared/views/topics.ts";
import { inbox, newJobId, readJob, saveJob } from "./JsonJobRepository.ts";
import { materialPages, materialTime } from "./pdfPages.ts";
import { AVATAR_INSTRUCTIONS, MATERIAL_INSTRUCTIONS, chosenText, exercisesInstructions } from "./prompts.ts";

const MAX_ATTEMPTS = 3; // a job that crashed the app three times is given up

export type JobRunnerDeps = {
  claude: IClaudeRunner;
  mode: IAppMode;
  // Adults approve their own material (ApproveJob). False when nothing was approved.
  approve: (kidId: string, jobId: string) => Promise<boolean>;
};

const saveJobLocked = (kidId: string, job: Job) => locked(practiceLock(kidId), () => saveJob(kidId, job));

// The subject and topic a new exercises job is for. Checked before the job starts, so the page hears about a topic
// that is gone. Always one topic: exercises without one would land in no chapter.
export async function checkExercises(kidId: string, subjectId: string, topicId: string): Promise<{ subject: Subject; topic: Topic }> {
  const subject = (await readKidFile(kidId, "subjects.json", [])).find((s) => s.id === subjectId);
  if (!subject) throw new KidError("Fach nicht gefunden");
  const topic = await findTopic(kidId, topicId); // a merged topic leads to the one that took over
  if (!topic || topic.subject !== subject.id) throw new KidError("Das Thema gibt es nicht mehr. Lade die Seite neu.");
  return { subject, topic };
}

export class JobRunner implements IJobs {
  readonly #busy = new Set<string>(); // jobs running right now (never run the same job twice at once)
  private readonly deps: JobRunnerDeps;

  constructor(deps: JobRunnerDeps) {
    this.deps = deps;
  }

  async drawAvatar(description: string, folder: string): Promise<AvatarAnswer> {
    const result = await this.deps.claude.ask({ instructions: AVATAR_INSTRUCTIONS, prompt: "Beschreibung: " + String(description).slice(0, 300), folder, tools: [] });
    if (!result.ok) return result;
    const svg = safeSvg(result.text);
    return svg ? { ok: true, svg } : { ok: false, error: "Das Bild von Claude war nicht in Ordnung." };
  }

  // Material (photos, PDFs or a text). Files uploaded together are one material: Claude reads them in one go and the
  // parents approve them once. Nobody has to choose a subject first: Claude finds subject and topic. Uploaded from a
  // subject or topic page (context), the material keeps that subject and topic. Returns once the entry and its job
  // are written; Claude works in the background.
  readMaterial(kidId: string, files: string[], notify: () => void, context?: MaterialContext): Promise<Job> {
    if (!files.length) return Promise.reject(new KidError("Wähl mindestens eine Datei."));
    return this.#startMaterial(kidId, { source: "file", files }, notify, context);
  }

  addMaterialText(kidId: string, text: string, notify: () => void, context?: MaterialContext): Promise<Job> {
    const t = String(text ?? "").trim();
    if (t.length < 10 || t.length > 4000) return Promise.reject(new KidError("Schreib zwischen 10 und 4000 Zeichen."));
    return this.#startMaterial(kidId, { source: "text", text: t }, notify, context);
  }

  async #startMaterial(kidId: string, source: MaterialSource, notify: () => void, context?: MaterialContext): Promise<Job> {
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
    this.#run(kidId, job, notify).catch(() => {});
    return job;
  }

  // Claude makes new exercises for one topic of a subject, aimed at the kid's stumbling blocks. They go to the inbox,
  // too. Returns once the job file is written (checked and written under the content lock, so a merge of the topic
  // either comes before and the check fails, or after and sees the running job).
  async makeExercises(kidId: string, subjectId: string, notify: () => void, topicId: string): Promise<Job> {
    const job = await locked(practiceLock(kidId), async () => {
      const { subject, topic } = await checkExercises(kidId, subjectId, topicId);
      const made: Job = { id: newJobId(), kind: "exercises", file: "", subjectId, subject: subject.name, title: "Neue Übungen: " + topic.name,
        topicId: topic.id, status: "running", created: new Date().toISOString() };
      await saveJob(kidId, made);
      return made;
    });
    notify();
    this.#run(kidId, job, notify).catch(() => {});
    return job;
  }

  // A worksheet came back as a photo: Claude reads it, the app checks it (worksheetCheck.ts).
  async returnWorksheet(kidId: string, sheetId: string, file: { name: string; bytes: ArrayBuffer }, notify: () => void): Promise<Job> {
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
    this.#run(kidId, job, notify).catch(() => {});
    return job;
  }

  inbox(kidId: string): Promise<Job[]> {
    return inbox(kidId);
  }

  // How many jobs Claude is working on right now. Moving the data folder waits until there are none.
  busyJobs(): number {
    return this.#busy.size;
  }

  // At start: every job that was still "running" was interrupted (crash, app closed). Start it again. After
  // MAX_ATTEMPTS tries it is marked as failed, so a job that crashes the app cannot do it forever.
  async resumeJobs(notify: (kidId: string) => void): Promise<number> {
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
        this.#run(kid.id, job, () => notify(kid.id)).catch(() => {});
      }
    }
    return resumed;
  }

  // "Nochmals versuchen" for a failed job.
  async retryJob(kidId: string, jobId: string, notify: () => void): Promise<void> {
    const job = await readJob(kidId, jobId);
    if (!job || job.status !== "failed") return;
    job.attempts = 0;
    await this.#run(kidId, job, notify);
  }

  // Adults approve their own material. Material that still waits (the mode was "kids" before, or the app stopped
  // between saving and approving) is approved now.
  async approveWaiting(notify: () => void): Promise<number> {
    if (!this.deps.mode.isAdults()) return 0;
    let approved = 0;
    for (const kid of await listKids()) {
      if (!this.deps.mode.isAdultProfile(kid.id)) continue; // older profiles of the folder are not used in this mode
      for (const job of await inbox(kid.id)) {
        if (job.status !== "waiting" || job.kind === "worksheet-check") continue;
        if (await this.#approve(kid.id, job.id)) approved++;
      }
    }
    if (approved) notify();
    return approved;
  }

  // Returns false when that did not work (the job keeps waiting, the next start tries again).
  #approve(kidId: string, jobId: string): Promise<boolean> {
    return this.deps.approve(kidId, jobId).catch((e) => { console.error("[jobs] auto approve failed", e); return false; });
  }

  // Does the work of one job and saves the result. Safe to call again for the same job after a crash.
  async #run(kidId: string, job: Job, notify: () => void): Promise<void> {
    const key = kidId + "/" + job.id;
    if (this.#busy.has(key)) return;
    this.#busy.add(key);
    const kind = job.kind ?? (job.file || job.text ? "material" : "exercises"); // jobs from older versions have no kind
    try {
      job.attempts = (job.attempts || 0) + 1;
      job.status = "running";
      delete job.error;
      await saveJobLocked(kidId, job); // remember the attempt before Claude starts
      if (kind === "worksheet-check") return await this.#check(kidId, job);
      const pages = kind === "material" && !job.text ? await materialPages(kidId, await materialFiles(kidId, job)) : 1;
      const result = kind === "material" ? await this.#materialAnswer(kidId, job, pages) : await this.#exercisesAnswer(kidId, job);
      const data = result.ok ? jsonFromText(result.text) : null;
      if (data) {
        Object.assign(job, { status: "waiting", title: kind === "material" ? String(data.title || job.title).slice(0, 120) : job.title, result: clean(data, pages) });
        if (kind === "material") await recognise(kidId, job, data);
      } else Object.assign(job, { status: "failed", error: result.ok ? "Claude hat kein lesbares Ergebnis geliefert." : result.error });
    } catch (e) {
      // The inbox shows the error: only a message written for people (errors.ts), the rest goes to the log.
      if (!(e instanceof KidError)) console.error("[jobs]", job.id, e);
      Object.assign(job, { status: "failed", error: messageFor(e) });
    } finally {
      // The job counts as busy until its result is saved (moving the data folder waits for that).
      try { await this.#finish(kidId, job, kind, notify); } finally { this.#busy.delete(key); }
    }
  }

  // Saves the result. A profile deleted while Claude was working stays deleted (no empty folder comes back).
  async #finish(kidId: string, job: Job, kind: string, notify: () => void): Promise<void> {
    if (!(await kidExists(kidId))) return notify();
    // Under the content lock, like every change of content: a merge or a move waits, or has already run.
    await locked(practiceLock(kidId), async () => {
      if (job.topicId) { // a topic merged meanwhile leads to the one that took over; one of another subject is dropped
        const topic = await findTopic(kidId, job.topicId);
        if (topic && topic.subject === job.subjectId) job.topicId = topic.id;
        else if (kind !== "exercises") delete job.topicId; // exercises are always for one topic: a retry fails again instead of making them for the whole subject
      }
      await saveJob(kidId, job);
    });
    // Adults approve their own material: it goes straight into practising (without a fitting subject, into a new one).
    const { mode } = this.deps;
    const auto = kind !== "worksheet-check" && job.status === "waiting" && mode.isAdults() && mode.isAdultProfile(kidId); // a kid's material still waits for the parents
    const approved = auto && (await this.#approve(kidId, job.id));
    if (!approved && job.kind === "material" && job.status === "waiting") await eventLog.tell(kidId, { type: "MaterialRead", title: job.title, subject: job.subject, topics: job.topics ?? [], tasks: job.result?.tasks.length ?? 0, adults: mode.isAdults() });
    notify();
  }

  async #check(kidId: string, job: Job): Promise<void> {
    const sheet = job.worksheetId ? await readWorksheet(kidId, job.worksheetId) : null;
    if (!sheet) throw new KidError("Das Arbeitsblatt gibt es nicht mehr.");
    const gone = () => kidExists(kidId).then((there) => !there);
    if (sheet.status === "checked") { job.status = "approved"; return; } // already done (e.g. checked before a crash)
    let items;
    try {
      const result = await readScan(kidId, sheet, this.deps.claude);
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
  async #materialAnswer(kidId: string, job: Job, pages: number): Promise<ClaudeReply> {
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
    const prompt = `${context}${chosenText(job)}\n\n`;
    const ask = this.deps.claude;
    if (job.text) return ask.ask({ instructions: MATERIAL_INSTRUCTIONS, prompt: `${prompt}Material as text (typed by the kid or the parents):\n${job.text}`, folder, tools: ["Skill"] });
    const files = await materialFiles(kidId, job);
    for (const file of files) {
      try { await fs.access(path.join(folder, "material", file)); } catch { throw new KidError(files.length > 1 ? "Eine der Dateien ist nicht mehr da. Lade das Material bitte nochmals hoch." : "Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch."); }
    }
    const list = files.map((f) => "material/" + f).join("\n");
    return ask.ask({ instructions: MATERIAL_INSTRUCTIONS, prompt: files.length > 1 ? `${prompt}Files (uploaded together: one material, read all of them and give one answer):\n${list}` : `${prompt}File: ${list}`,
      folder, tools: ["Read", "Skill"], timeLimitMs: materialTime(pages) });
  }

  async #exercisesAnswer(kidId: string, job: Job): Promise<ClaudeReply> {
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
    const prompt = JSON.stringify({ subject: subject.name, ...(topic ? { topic: topic.name } : {}), stumblingBlocks: blocks, words: words.map((w) => [w.question, w.answer]), earlierTasks: tasks.map((t) => t.question) });
    return this.deps.claude.ask({ instructions: exercisesInstructions(profile.age || 11, topic?.name), prompt, folder: kidFolder(kidId), tools: ["Skill"] });
  }
}

const SCAN = /\.(jpe?g|png|heic|pdf)$/i;

// The subject (and topic) material is uploaded for, as the job keeps it. The topic's name stays as suggestion: if the
// topic is gone by the approval, it is made again (like a topic Claude found).
async function chosenPlace(kidId: string, context?: MaterialContext): Promise<Partial<Job>> {
  if (!context?.subjectId) return {};
  const subject = (await readKidFile(kidId, "subjects.json", [])).find((s) => s.id === context.subjectId);
  if (!subject) throw new KidError("Dieses Fach gibt es nicht mehr. Lade die Seite neu.");
  if (!context.topicId) return { subjectId: subject.id, subject: subject.name, chosen: "subject" };
  const topic = await findTopic(kidId, context.topicId); // a merged topic leads to the one that took over
  if (!topic || topic.subject !== subject.id) throw new KidError("Das Thema gibt es nicht mehr. Lade die Seite neu.");
  return { subjectId: subject.id, subject: subject.name, topicId: topic.id, suggestedTopic: topic.name, chosen: "topic" };
}

// The files of a material job: in its entry in material.json; a job from before entries existed has its own file.
async function materialFiles(kidId: string, job: Job): Promise<string[]> {
  const entry = job.materialId ? (await readKidFile(kidId, "material.json", [])).find((e) => e.id === job.materialId) : undefined;
  const files = (entry?.files.length ? entry.files : job.file ? [job.file] : []).map((f) => path.basename(f));
  if (!files.length) throw new KidError("Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch.");
  return files;
}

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
  // The topic: one of the subject's topics (by id, or by the name Claude suggested), or the name of a new one (made
  // when the material is approved).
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

// The stumbling blocks of one topic: from its approved material (still current in the subject) and the mistakes in
// recent sessions on its tasks and words. New exercises for a topic aim only at these.
async function topicBlocks(kidId: string, subject: Subject, topicId: string, topics: Topic[]): Promise<string[]> {
  const [tasks, words, sessions] = await Promise.all([readKidFile(kidId, "tasks.json", []), readKidFile(kidId, "words.json", []), recentSessions(kidId, 30)]);
  const inTopic = (id?: string) => sameTopic(topics, id, topicId);
  const fromMaterial = (await inbox(kidId)).filter((j) => j.status === "approved" && inTopic(j.topicId))
    .flatMap((j) => j.result?.stumblingBlocks ?? []).filter((b) => subject.stumblingBlocks.includes(b));
  const ids = new Set([...tasks, ...words].filter((x) => inTopic(x.topicId)).map((x) => x.id));
  const fromPractice = sessions.flatMap((s) => s.tasks).filter((x) => !x.correct && x.tag && ids.has(x.taskId ?? x.wordId ?? "")).map((x) => x.tag!);
  return [...new Set([...fromMaterial, ...fromPractice])].slice(0, 6);
}
