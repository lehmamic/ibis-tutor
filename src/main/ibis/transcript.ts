// transcript.ts – What was said in a talk, written down at once: kids/<id>/tutor/talk.jsonl.
//
// The panel starts empty at every app start. Ibis remembers a talk through its journal note (`note`).
// But a talk can end without a note: the app is closed, crashes, updates, or Claude does not answer.
// So the app writes every message of a talk into this file right away. Then:
//   note written            → the lines Claude had seen go away (the note covers them)
//   talk ended without note → the app puts the last messages into the journal itself, word for word
//   app start               → lines left from the last run (closed, crashed) go into the journal too
// Only talks in which the kid said something count: a greeting alone is not worth a journal entry.
// Nothing has to wait for Claude when the app quits. The journal is written before the lines go away,
// so a crash in between can write an entry twice, but never loses one.
//
// One line per message: { "at": "…", "talk": "<episode id>", "from": "kid" | "ibis", "text": "…" }.
// A missing or broken file counts as empty; a broken line is skipped.

import fs from "node:fs/promises";
import path from "node:path";
import { kidFolder } from "../storage.ts";
import { appendJournal } from "../learning.ts";

export type TranscriptLine = { at: string; talk: string; from: "kid" | "ibis"; text: string };

const JOURNAL_MAX = 500; // a journal entry is at most this long (see appendJournal)
const LABEL = { kid: "Kind", ibis: "Ibis" };

const fileOf = (kidId: string) => path.join(kidFolder(kidId), "tutor", "talk.jsonl");

// All changes to one kid's file run one after the other, so an append never gets lost in a rewrite.
const queues = new Map<string, Promise<unknown>>();
function inTurn<T>(kidId: string, work: () => Promise<T>): Promise<T> {
  const next = (queues.get(kidId) ?? Promise.resolve()).then(work, work);
  queues.set(kidId, next.catch(() => {}));
  return next;
}

async function readLines(kidId: string): Promise<TranscriptLine[]> {
  let text = "";
  try { text = await fs.readFile(fileOf(kidId), "utf8"); } catch { return []; }
  const out: TranscriptLine[] = [];
  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    try {
      const l = JSON.parse(raw);
      if (typeof l?.talk === "string" && (l.from === "kid" || l.from === "ibis") && typeof l.text === "string") out.push(l);
    } catch { /* a broken line is skipped */ }
  }
  return out;
}

// Writes the file anew with these lines (through a temporary file). No lines left: the file goes away.
async function keepLines(kidId: string, lines: TranscriptLine[]): Promise<void> {
  const file = fileOf(kidId);
  if (!lines.length) { await fs.rm(file, { force: true }); return; }
  const temp = file + ".tmp";
  await fs.writeFile(temp, lines.map((l) => JSON.stringify(l)).join("\n") + "\n", "utf8");
  await fs.rename(temp, file);
}

// The end of a text, at most `max` long (JavaScript length), never cutting an emoji in half.
function tail(text: string, max: number): string {
  const chars = Array.from(text);
  let out = "";
  for (let i = chars.length - 1; i >= 0 && out.length + chars[i].length <= max; i--) out = chars[i] + out;
  return out;
}

// The newest messages that fit into one journal entry, oldest first.
export function journalText(lines: TranscriptLine[]): string {
  const head = "Talk ended without a note. Last messages: ";
  let body = "";
  for (const l of [...lines].reverse()) {
    const part = `${LABEL[l.from]}: ${l.text.replace(/\s+/g, " ").trim()}`;
    const joined = body ? part + " | " + body : part;
    if (head.length + joined.length <= JOURNAL_MAX) { body = joined; continue; }
    // The oldest message that does not fit any more: only its end, if there is room for some words.
    const room = JOURNAL_MAX - head.length - (body ? body.length + 3 : 0);
    if (room > 20) body = "…" + tail(part, room - 1) + (body ? " | " + body : "");
    break;
  }
  return head + body;
}

// A message of a talk: kid or Ibis.
export function record(kidId: string, talk: string, from: "kid" | "ibis", text: string): Promise<void> {
  const line: TranscriptLine = { at: new Date().toISOString(), talk, from, text: String(text).slice(0, 500) };
  return inTurn(kidId, async () => {
    await fs.mkdir(path.dirname(fileOf(kidId)), { recursive: true });
    await fs.appendFile(fileOf(kidId), JSON.stringify(line) + "\n", "utf8");
  });
}

// Ibis wrote its note for this talk: the lines up to `seenUntil` (ISO time, default: all) are not needed any more.
export function forget(kidId: string, talk: string, seenUntil?: string): Promise<void> {
  const covered = (l: TranscriptLine) => l.talk === talk && (!seenUntil || l.at <= seenUntil);
  return inTurn(kidId, async () => {
    const lines = await readLines(kidId);
    if (lines.some(covered)) await keepLines(kidId, lines.filter((l) => !covered(l)));
  });
}

// Resolves when every change asked for so far is written (for tests, and for code that must read after a write).
export function settled(kidId: string): Promise<void> {
  return inTurn(kidId, async () => {});
}

// A talk ended without a note (or, without `talk`, every talk left from the last run):
// the app writes the last messages into the journal itself, one entry per talk, then forgets them.
export function toJournal(kidId: string, talk?: string): Promise<number> {
  return inTurn(kidId, async () => {
    const lines = await readLines(kidId);
    const mine = talk ? lines.filter((l) => l.talk === talk) : lines;
    if (!mine.length) return 0;
    const talks = [...new Set(mine.map((l) => l.talk))].filter((t) => mine.some((l) => l.talk === t && l.from === "kid"));
    for (const t of talks) await appendJournal(kidId, { kind: "talk", text: journalText(mine.filter((l) => l.talk === t)) });
    await keepLines(kidId, talk ? lines.filter((l) => l.talk !== talk) : []);
    return talks.length;
  });
}

export const transcriptFile = fileOf;
