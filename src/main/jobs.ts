// jobs.ts – The tasks Claude Code does for Ibis Studio.
//
// Each job is a small function: it tells Claude exactly what to do
// and checks the result before it goes into the app.

import fs from "node:fs/promises";
import path from "node:path";
import { kidFolder, listKids, readJson, writeJson, readKidFile, writeKidFile } from "./storage.ts";
import { askClaude, jsonFromText, safeSvg } from "./claude.ts";
import { clean } from "./clean.ts";
import { readWorksheet, writeWorksheet } from "./learning.ts";
import { applyCheck, mergeCheck, readScan } from "./worksheetCheck.ts";
import type { AvatarAnswer, ClaudeAnswer, Job, Profile, Subject, Task, Word } from "../shared/types.ts";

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

// The result goes into the inbox. Only after the parents approve do the words go into the flashcards.
export async function readMaterial(kidId: string, fileName: string, subject: { id: string; name: string }, notify: () => void): Promise<void> {
  const job: Job = { id: newJobId(), kind: "material", file: fileName, subjectId: subject.id, subject: subject.name, title: fileName, status: "running", created: new Date().toISOString() };
  await writeJson(jobFile(kidId, job.id), job);
  notify();
  await runJob(kidId, job, notify);
}

// Claude makes new exercises for one subject, aimed at the kid's stumbling blocks. They go to the inbox, too.
export async function makeExercises(kidId: string, subjectId: string, notify: () => void): Promise<void> {
  const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) throw new Error("Fach nicht gefunden");
  const job: Job = { id: newJobId(), kind: "exercises", file: "", subjectId, subject: subject.name, title: "Neue Übungen: " + subject.name, status: "running", created: new Date().toISOString() };
  await writeJson(jobFile(kidId, job.id), job);
  notify();
  await runJob(kidId, job, notify);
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
  try {
    job.attempts = (job.attempts || 0) + 1;
    job.status = "running";
    delete job.error;
    await writeJson(jobFile(kidId, job.id), job); // remember the attempt before Claude starts
    const kind = job.kind ?? (job.file ? "material" : "exercises");
    if (kind === "worksheet-check") return await runCheck(kidId, job);
    const result = kind === "material" ? await materialAnswer(kidId, job) : await exercisesAnswer(kidId, job);
    const data = result.ok ? jsonFromText(result.text) : null;
    if (data) Object.assign(job, { status: "waiting", title: job.file ? String(data.title || job.file).slice(0, 120) : job.title, result: clean(data) });
    else Object.assign(job, { status: "failed", error: result.ok ? "Claude hat kein lesbares Ergebnis geliefert." : result.error });
  } catch (e) {
    Object.assign(job, { status: "failed", error: e instanceof Error ? e.message : String(e) });
  } finally {
    busy.delete(kidId + "/" + job.id);
    await writeJson(jobFile(kidId, job.id), job);
    notify();
  }
}

// ---------- 5. Check a worksheet that came back as a photo ----------
const SCAN = /\.(jpe?g|png|heic|pdf)$/i;

export async function returnWorksheet(kidId: string, sheetId: string, file: { name: string; bytes: ArrayBuffer }, notify: () => void): Promise<Job> {
  const sheet = await readWorksheet(kidId, sheetId);
  if (!sheet) throw new Error("Unbekanntes Arbeitsblatt");
  const ext = (SCAN.exec(String(file.name))?.[1] || "").toLowerCase();
  if (!ext) throw new Error("Nur Fotos (JPG, PNG, HEIC) oder PDF.");
  sheet.scan = sheet.id + "-scan." + ext;
  sheet.status = "returned";
  await fs.writeFile(path.join(kidFolder(kidId), "worksheets", sheet.scan), Buffer.from(file.bytes));
  await writeWorksheet(kidId, sheet);
  const job: Job = { id: newJobId(), kind: "worksheet-check", worksheetId: sheet.id, file: sheet.scan, subjectId: sheet.subject, subject: sheet.subject, title: "Blatt " + sheet.code, status: "running", created: new Date().toISOString() };
  await writeJson(jobFile(kidId, job.id), job);
  notify();
  runJob(kidId, job, notify).catch(() => {});
  return job;
}

async function runCheck(kidId: string, job: Job): Promise<void> {
  const sheet = job.worksheetId ? await readWorksheet(kidId, job.worksheetId) : null;
  if (!sheet) throw new Error("Das Arbeitsblatt gibt es nicht mehr.");
  if (sheet.status === "checked") { job.status = "approved"; return; } // already done (e.g. checked before a crash)
  const result = await readScan(kidId, sheet);
  const data = result.ok ? jsonFromText(result.text) : null;
  if (!data) throw new Error(result.ok ? "Claude konnte das Foto nicht lesen." : result.error);
  const { right, total, unsure } = await applyCheck(kidId, sheet, mergeCheck(sheet, data));
  Object.assign(job, { status: "approved", title: `Blatt ${sheet.code}: ${right} von ${total} richtig${unsure ? `, ${unsure} unklar` : ""}` });
}

async function materialAnswer(kidId: string, job: Job): Promise<ClaudeAnswer> {
  const folder = kidFolder(kidId);
  const file = path.basename(job.file);
  try { await fs.access(path.join(folder, "material", file)); } catch { throw new Error("Die Datei ist nicht mehr da. Lade sie bitte nochmals hoch."); }
  const instructions = "Du hilfst in einer Lern-App für ein Schweizer Primarschulkind. Benutze den Skill «ibis:material». " +
    "Lies die angegebene Datei (Foto oder PDF einer Lehrmittelseite oder eines ausgefüllten Arbeitsblatts) und antworte NUR mit JSON nach dem Format im Skill. " +
    "Übernimm NIE Namen, Adressen, E-Mails oder andere private Angaben des Kindes oder seiner Familie.";
  return askClaude({ instructions, prompt: `Fach: ${job.subject}. Datei: material/${file}`, folder, tools: ["Read", "Skill"] });
}

async function exercisesAnswer(kidId: string, job: Job): Promise<ClaudeAnswer> {
  const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
  const subject = subjects.find((s) => s.id === job.subjectId);
  if (!subject) throw new Error("Das Fach gibt es nicht mehr.");
  const profile = await readKidFile(kidId, "profile.json", {} as Profile);
  const words = (await readKidFile(kidId, "words.json", [])).filter((w) => w.subject === subject.id).slice(0, 60);
  const tasks = (await readKidFile(kidId, "tasks.json", [])).filter((t) => t.subject === subject.id).slice(0, 20);
  const instructions = "Du erstellst Übungen für eine Lern-App (Schweizer Primarschule). Benutze den Skill «ibis:material» für das JSON-Format. " +
    `Das Kind ist ${profile.age || 11} Jahre alt. Erstelle 15 neue, abwechslungsreiche Übungen mit Stufen 1 bis 5, ` +
    "vor allem zu den Stolpersteinen. Bleib beim Stoff aus den Wörtern und bisherigen Aufgaben. Antworte NUR mit JSON (kind = \"exercises\").";
  const prompt = JSON.stringify({ fach: subject.name, stolpersteine: subject.stumblingBlocks, woerter: words.map((w) => [w.question, w.answer]), bisherigeAufgaben: tasks.map((t) => t.question) });
  return askClaude({ instructions, prompt, folder: kidFolder(kidId), tools: ["Skill"] });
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
        await writeJson(jobFile(kid.id, job.id), job);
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
  if (!/^job-\d+$/.test(jobId)) throw new Error("Invalid job");
  const job = await readJson<Job | null>(jobFile(kidId, jobId), null);
  if (!job || job.status !== "failed") return;
  job.attempts = 0;
  await runJob(kidId, job, notify);
}

export async function inbox(kidId: string): Promise<Job[]> {
  const folder = path.join(kidFolder(kidId), "inbox");
  let names: string[] = [];
  try { names = (await fs.readdir(folder)).filter((n) => n.endsWith(".json")); } catch { return []; }
  const list = await Promise.all(names.map((n) => readJson<Job | null>(path.join(folder, n), null)));
  return list.filter((j): j is Job => j !== null).sort((a, b) => b.created.localeCompare(a.created));
}

// Parents approve or reject. On approval, words and stumbling blocks go into the subject.
export async function decide(kidId: string, jobId: string, approve: boolean): Promise<void> {
  if (!/^job-\d+$/.test(jobId)) throw new Error("Invalid job");
  const file = path.join(kidFolder(kidId), "inbox", jobId + ".json");
  const job = await readJson<Job | null>(file, null);
  if (!job || job.status !== "waiting") return;
  job.status = approve ? "approved" : "rejected";
  if (approve && job.result) {
    const words: Word[] = await readKidFile(kidId, "words.json", []);
    job.result.words.forEach((w, i) => words.push({ id: "w-" + Date.now().toString(36) + "-" + i, subject: job.subjectId, question: w.question, answer: w.answer, source: job.title }));
    await writeKidFile(kidId, "words.json", words);
    const tasks: Task[] = await readKidFile(kidId, "tasks.json", []);
    job.result.tasks.forEach((t, i) => tasks.push({ ...t, id: "t-" + Date.now().toString(36) + "-" + i, subject: job.subjectId, source: job.title }));
    await writeKidFile(kidId, "tasks.json", tasks);
    const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
    const s = subjects.find((x) => x.id === job.subjectId);
    if (s) {
      s.material = (s.material || 0) + 1;
      s.stumblingBlocks = [...new Set([...job.result.stumblingBlocks, ...s.stumblingBlocks])].slice(0, 6);
      await writeKidFile(kidId, "subjects.json", subjects);
    }
  }
  await writeJson(file, job);
}
