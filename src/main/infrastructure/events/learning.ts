// learning.ts – Small files that remember the learning between Ibis conversations.
//
// Ibis (Claude) starts a fresh, short conversation for each activity. So it does not forget,
// it writes a journal, and the app writes down events Ibis has not heard about yet.
//   journal.jsonl   one note per conversation, written by Ibis
//   events.jsonl    "the kid added an exam" … taken by the next conversation
//   events.taking.jsonl  events being taken right now; a crash leaves them here for the next take
//   worksheets/     one JSON file per printed worksheet
// ".jsonl" means one JSON object per line: adding a line never breaks the lines before.

import fs from "node:fs/promises";
import path from "node:path";
import { appendDurable, eventsLock, kidFolder, locked, readJson, writeJson } from "../persistence/storage.ts";
import type { IbisEvent } from "../../application/abstractions/IEventLog.ts";
import type { JournalEntry } from "../../application/abstractions/IJournal.ts";
import type { WorksheetRecord } from "../../../shared/views/worksheets.ts";

// Ids like "g-mi8x2k-3": time in base 36 plus a counter, so two ids in the same millisecond differ.
let lastTime = 0, counter = 0;
export function newId(prefix: string): string {
  const now = Date.now();
  counter = now === lastTime ? counter + 1 : 0;
  lastTime = now;
  return `${prefix}-${now.toString(36)}-${counter.toString(36)}`;
}

async function readLines<T>(file: string): Promise<T[]> {
  let text = "";
  try { text = await fs.readFile(file, "utf8"); } catch { return []; }
  return parseLines<T>(text);
}

function parseLines<T>(text: string): T[] {
  const out: T[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* a broken line is skipped, never a crash */ }
  }
  return out;
}

async function appendLine(file: string, value: unknown): Promise<void> {
  await appendDurable(file, JSON.stringify(value) + "\n");
}

// ---------- Journal ----------
export async function appendJournal(kidId: string, entry: Omit<JournalEntry, "at">): Promise<void> {
  await appendLine(path.join(kidFolder(kidId), "journal.jsonl"), { at: new Date().toISOString(), kind: entry.kind, text: String(entry.text).slice(0, 500) });
}

export async function readJournal(kidId: string, last = 10): Promise<JournalEntry[]> {
  return (await readLines<JournalEntry>(path.join(kidFolder(kidId), "journal.jsonl"))).slice(-last);
}

// ---------- Events ----------
// If Ibis is talking right now, the host takes the event at once (it returns true).
// Otherwise the event is written to events.jsonl and the next conversation reads it.
type EventSink = (kidId: string, text: string) => boolean;
let sink: EventSink | null = null;
export function setEventSink(fn: EventSink | null): void { sink = fn; }

// Never throws: an event only tells Ibis what happened. The change itself is saved already, so a full disk
// or a profile deleted meanwhile must not turn it into a failed change.
export async function pushEvent(kidId: string, text: string): Promise<void> {
  try { await saveEvent(kidId, text); } catch (e) { console.error("[events] not saved", e); }
}

// The same, but throws when the event could not be saved: for a caller that keeps its data until the
// event is safe (ibis/transcript.ts keeps a talk in its file).
export async function saveEvent(kidId: string, text: string): Promise<void> {
  if (sink?.(kidId, String(text).slice(0, 300))) return;
  const file = path.join(kidFolder(kidId), "events.jsonl");
  const line = { at: new Date().toISOString(), text: String(text).slice(0, 300) };
  await locked(eventsLock(kidId), () => appendLine(file, line));
}

// Returns the events and removes them, so each event reaches Ibis once. The new events are moved to
// events.taking.jsonl first, so an event added meanwhile goes into a new events.jsonl. A file is removed only
// after it was read: a crash or a broken file leaves the events on disk for the next take. Never throws.
export async function takeEvents(kidId: string): Promise<IbisEvent[]> {
  const folder = kidFolder(kidId);
  const file = path.join(folder, "events.jsonl");
  const taking = path.join(folder, "events.taking.jsonl");
  return locked(eventsLock(kidId), async () => {
    try {
      await moveToTaking(file, taking);
      let text = "";
      try { text = await fs.readFile(taking, "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
      await fs.rm(taking, { force: true }).catch((e) => console.error("[events] taken but not removed", e));
      return parseLines<IbisEvent>(text);
    } catch (e) {
      console.error("[events] not taken", e);
      return [];
    }
  });
}

// A take that crashed left events.taking.jsonl: the new events are added after the old ones, then removed.
async function moveToTaking(file: string, taking: string): Promise<void> {
  try {
    if (!(await fs.lstat(file)).isFile()) { console.error("[events] not a file, left alone:", file); return; }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
    throw e;
  }
  try {
    await fs.lstat(taking);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    await fs.rename(file, taking);
    return;
  }
  await appendDurable(taking, "\n" + (await fs.readFile(file, "utf8")));
  await fs.rm(file);
}

// ---------- Worksheets ----------
function worksheetFile(kidId: string, id: string): string {
  if (!/^ws-[a-z0-9-]+$/.test(id)) throw new Error("Invalid worksheet id");
  return path.join(kidFolder(kidId), "worksheets", id + ".json");
}

export async function readWorksheet(kidId: string, id: string): Promise<WorksheetRecord | null> {
  return readJson<WorksheetRecord | null>(worksheetFile(kidId, id), null);
}

export async function writeWorksheet(kidId: string, sheet: WorksheetRecord): Promise<void> {
  await writeJson(worksheetFile(kidId, sheet.id), sheet);
}

export async function listWorksheets(kidId: string): Promise<WorksheetRecord[]> {
  let names: string[] = [];
  try { names = (await fs.readdir(path.join(kidFolder(kidId), "worksheets"))).filter((n) => /^ws-[a-z0-9-]+\.json$/.test(n)); } catch { return []; }
  const list = await Promise.all(names.map((n) => readWorksheet(kidId, n.slice(0, -5)).catch(() => null)));
  return list.filter((w): w is WorksheetRecord => w !== null).sort((a, b) => b.created.localeCompare(a.created));
}
