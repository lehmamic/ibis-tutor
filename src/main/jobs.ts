// jobs.ts – The tasks Claude Code does for Ibis Studio.
//
// Each job is a small function: it tells Claude exactly what to do
// and checks the result before it goes into the app.

import fs from "node:fs/promises";
import path from "node:path";
import { kidFolder, readJson, writeJson, readKidFile, writeKidFile } from "./storage.ts";
import { askClaude, jsonFromText, safeSvg } from "./claude.ts";
import type { AvatarAnswer, ClaudeAnswer, Graphic, Job, MaterialResult, Profile, Subject, Task, Word } from "../shared/types.ts";

// ---------- 1. "Frag Ibis" (mini chat) ----------
export async function ibisAnswers(kidId: string, question: string, context: string): Promise<ClaudeAnswer> {
  const profile = await readKidFile(kidId, "profile.json", {} as Profile);
  const instructions = [
    "Du bist Ibis, ein freundlicher Lernvogel in der App «Ibis Studio».",
    `Du sprichst mit einem Kind (${profile.age || 11} Jahre, ${profile.grade || "Primarschule"}) in der Schweiz.`,
    "Antworte auf Deutsch mit Schweizer Schreibweise (ss statt ß), kurz (höchstens 4 Sätze), freundlich und altersgerecht.",
    "Verrate bei Übungsaufgaben nie die Lösung. Gib stattdessen einen Tipp oder erkläre den Weg mit einem anderen Beispiel.",
    "Bei Fragen, die nichts mit Lernen zu tun haben, antworte kurz und lenke freundlich zum Lernen zurück.",
    "Frag nie nach Adresse, Telefonnummer oder anderen privaten Angaben.",
  ].join(" ");
  const prompt = context ? `Gerade offen in der App: ${context}\n\nFrage des Kindes: ${question}` : question;
  const result = await askClaude({ instructions, prompt, folder: kidFolder(kidId), tools: [], model: "haiku" });
  return result.ok ? { ok: true, text: result.text.trim() } : result;
}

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

// ---------- 3. Read material (photo or PDF) ----------
// The result goes into the inbox. Only after the parents approve do the words go into the flashcards.
export async function readMaterial(kidId: string, fileName: string, subject: { id: string; name: string }, notify: () => void): Promise<void> {
  const subjectName = subject.name;
  const folder = kidFolder(kidId);
  const jobId = "job-" + Date.now();
  const job: Job = { id: jobId, file: fileName, subjectId: subject.id, subject: subjectName, title: fileName, status: "running", created: new Date().toISOString() };
  const jobFile = path.join(folder, "inbox", jobId + ".json");
  await writeJson(jobFile, job);
  notify();

  const instructions = "Du hilfst in einer Lern-App für ein Schweizer Primarschulkind. Benutze den Skill «ibis-material». " +
    "Lies die angegebene Datei (Foto oder PDF einer Lehrmittelseite oder eines ausgefüllten Arbeitsblatts) und antworte NUR mit JSON nach dem Format im Skill. " +
    "Übernimm NIE Namen, Adressen, E-Mails oder andere private Angaben des Kindes oder seiner Familie.";
  const result = await askClaude({ instructions, prompt: `Fach: ${subjectName}. Datei: material/${fileName}`, folder, tools: ["Read", "Skill"] });
  const data = result.ok ? jsonFromText(result.text) : null;
  if (data) Object.assign(job, { status: "waiting", title: String(data.title || fileName).slice(0, 120), result: clean(data) });
  else Object.assign(job, { status: "failed", error: result.ok ? "Claude hat kein lesbares Ergebnis geliefert." : result.error });
  await writeJson(jobFile, job);
  notify();
}

// Only keep the fields we expect, and make every text short. Never trust data blindly.
function clean(d: Record<string, unknown>): MaterialResult {
  const str = (s: unknown, n: number) => String(s || "").slice(0, n);
  const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  return {
    summary: str(d.summary, 400),
    kind: d.kind === "worksheet" ? "worksheet" : d.kind === "exercises" ? "exercises" : "textbook",
    tasks: list(d.tasks).slice(0, 60).map(cleanTask).filter((t): t is Omit<Task, "id" | "subject"> => t !== null),
    words: list(d.words).slice(0, 200).map((w) => ({ question: str(w.question, 120), answer: str(w.answer, 120) })).filter((w) => w.question && w.answer),
    stumblingBlocks: list(d.stumblingBlocks).slice(0, 10).map((s) => str(s, 160)),
    goals: list(d.goals).slice(0, 10).map((s) => str(s, 160)),
  };
}

// Check one exercise from Claude. Anything strange is thrown away.
function cleanTask(x: any): Omit<Task, "id" | "subject"> | null {
  const str = (s: unknown, n: number) => String(s ?? "").slice(0, n);
  const kind = ["choice", "word", "number"].includes(x?.kind) ? x.kind : null;
  const solutions = Array.isArray(x?.solutions) ? x.solutions.slice(0, 6).map((s: unknown) => str(s, 120)).filter(Boolean) : [];
  if (!kind || !solutions.length) return null;
  const question = (Array.isArray(x.question) ? x.question : [x.question]).slice(0, 6)
    .map((p: any) => (typeof p === "string" ? str(p, 300) : p && typeof p.big === "string" ? { big: str(p.big, 200), ...(p.lang ? { lang: str(p.lang, 5) } : {}) } : null))
    .filter(Boolean);
  const choices = kind === "choice" && Array.isArray(x.choices) ? [...new Set(x.choices.slice(0, 5).map((c: unknown) => str(c, 120)))] as string[] : undefined;
  if (kind === "choice" && !choices?.includes(solutions[0])) return null; // the right answer must be one of the choices
  return {
    topic: str(x.topic, 60) || "Übung", level: Math.min(5, Math.max(1, Number(x.level) || 1)), kind, question, choices, solutions,
    explain: str(x.explain, 400), hint: str(x.hint, 200), graphic: cleanGraphic(x.graphic),
  };
}

function cleanGraphic(g: any): Graphic | undefined {
  const svg = g?.type === "svg" ? safeSvg(String(g.svg || "")) : null;
  return svg ? { type: "svg", svg, alt: String(g.alt || "Grafik").slice(0, 120) } : undefined;
}

// ---------- 4. Make new exercises ----------
// Claude makes new exercises for one subject, aimed at the kid's stumbling blocks. They go to the inbox, too.
export async function makeExercises(kidId: string, subjectId: string, notify: () => void): Promise<void> {
  const folder = kidFolder(kidId);
  const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) throw new Error("Fach nicht gefunden");
  const profile = await readKidFile(kidId, "profile.json", {} as Profile);
  const words = (await readKidFile(kidId, "words.json", [])).filter((w) => w.subject === subjectId).slice(0, 60);
  const tasks = (await readKidFile(kidId, "tasks.json", [])).filter((t) => t.subject === subjectId).slice(0, 20);
  const jobId = "job-" + Date.now();
  const job: Job = { id: jobId, file: "", subjectId, subject: subject.name, title: "Neue Übungen: " + subject.name, status: "running", created: new Date().toISOString() };
  const jobFile = path.join(folder, "inbox", jobId + ".json");
  await writeJson(jobFile, job);
  notify();
  const instructions = "Du erstellst Übungen für eine Lern-App (Schweizer Primarschule). Benutze den Skill «ibis-material» für das JSON-Format. " +
    `Das Kind ist ${profile.age || 11} Jahre alt. Erstelle 15 neue, abwechslungsreiche Übungen mit Stufen 1 bis 5, ` +
    "vor allem zu den Stolpersteinen. Bleib beim Stoff aus den Wörtern und bisherigen Aufgaben. Antworte NUR mit JSON (kind = \"exercises\").";
  const prompt = JSON.stringify({ fach: subject.name, stolpersteine: subject.stumblingBlocks, woerter: words.map((w) => [w.question, w.answer]), bisherigeAufgaben: tasks.map((t) => t.question) });
  const result = await askClaude({ instructions, prompt, folder, tools: ["Skill"] });
  const data = result.ok ? jsonFromText(result.text) : null;
  if (data) Object.assign(job, { status: "waiting", result: clean(data) });
  else Object.assign(job, { status: "failed", error: result.ok ? "Claude hat kein lesbares Ergebnis geliefert." : result.error });
  await writeJson(jobFile, job);
  notify();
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
