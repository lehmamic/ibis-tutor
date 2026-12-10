// transcript.ts – What was said in a talk, written down at once: kids/<id>/tutor/talk.jsonl.
//
// The panel starts empty at every app start. Ibis remembers a talk through its journal note (`note`).
// But a talk can end without a note: the app is closed, crashes, updates, or Claude does not answer.
// So the app writes every message of a talk into this file right away. Then:
//   note written            → the lines Claude had seen go away (the note covers them)
//   talk ended without note → the app puts the last messages into the journal itself, word for word
//   app start               → lines left from the last run (closed, crashed) go into the journal too
// App events that went straight into an open talk ("[app] kid added an exam") are written down too. If no note
// covers them, they go back to events.jsonl, so the next talk still hears them.
// Only talks in which the kid said something count: a greeting alone is not worth a journal entry.
// A talk in which Ibis never answered (Claude was not there) becomes an event instead: Ibis has not heard it
// yet, and events do not push Ibis' notes out of the journal it reads (the last 10).
// Nothing has to wait for Claude when the app quits. The journal is written before the lines go away,
// so a crash in between can write an entry twice, but never loses one.
//
// One line per message: { "at": "…", "n": 7, "talk": "<episode id>", "from": "kid" | "ibis" | "app", "text": "…" }.
// A missing or broken file counts as empty; a broken line is skipped.

import fs from 'node:fs/promises';
import path from 'node:path';

import { eventLog } from '../events/JsonlEventLog.ts';
import { appendDurable, kidFolder, writeFileAtomic } from '../persistence/storage.ts';
import { appendJournal } from './FileJournal.ts';

export type TranscriptFrom = 'kid' | 'ibis' | 'app';
export type TranscriptLine = { at: string; n?: number; talk: string; from: TranscriptFrom; text: string };

// Every recorded line gets the next number. Numbers only go up (unlike the clock), so "what had Claude seen
// when its turn was sent" is exact: lines up to the number at sending time. They count within one app run,
// which is enough: a note only covers lines of its own talk, and a talk never outlives the app run.
let lastNumber = 0;
export const currentNumber = (): number => lastNumber;

const JOURNAL_MAX = 500; // a journal entry is at most this long (see appendJournal)
const EVENT_MAX = 300; // an event is at most this long (see infrastructure/events/eventFile.ts, saveEvent)
const LABEL = { kid: 'Kind', ibis: 'Ibis', app: 'App' };

const fileOf = (kidId: string) => path.join(kidFolder(kidId), 'tutor', 'talk.jsonl');

// All changes to one kid's file run one after the other, so an append never gets lost in a rewrite.
const queues = new Map<string, Promise<unknown>>();
function inTurn<T>(kidId: string, work: () => Promise<T>): Promise<T> {
  const next = (queues.get(kidId) ?? Promise.resolve()).then(work, work);
  queues.set(
    kidId,
    next.catch(() => {}),
  );
  return next;
}

async function readLines(kidId: string): Promise<TranscriptLine[]> {
  let text: string;
  try {
    text = await fs.readFile(fileOf(kidId), 'utf8');
  } catch {
    return [];
  }
  const out: TranscriptLine[] = [];
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue;
    try {
      const l = JSON.parse(raw);
      if (
        typeof l?.talk === 'string' &&
        (l.from === 'kid' || l.from === 'ibis' || l.from === 'app') &&
        typeof l.text === 'string'
      )
        out.push(l);
    } catch {
      /* a broken line is skipped */
    }
  }
  return out;
}

// Writes the file anew with these lines (through a temporary file). No lines left: the file goes away.
async function keepLines(kidId: string, lines: TranscriptLine[]): Promise<void> {
  const file = fileOf(kidId);
  if (!lines.length) {
    await fs.rm(file, { force: true });
    return;
  }
  await writeFileAtomic(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
}

// The end of a text, at most `max` long (JavaScript length), never cutting an emoji in half.
function tail(text: string, max: number): string {
  const chars = Array.from(text);
  let out = '';
  for (let i = chars.length - 1; i >= 0 && out.length + chars[i].length <= max; i--) out = chars[i] + out;
  return out;
}

// The newest messages that fit into `max` (with `head` in front), oldest first.
function lastMessages(lines: TranscriptLine[], head: string, max: number): string {
  let body = '';
  for (const l of [...lines].reverse()) {
    const part = `${LABEL[l.from]}: ${l.text.replace(/\s+/g, ' ').trim()}`;
    const joined = body ? part + ' | ' + body : part;
    if (head.length + joined.length <= max) {
      body = joined;
      continue;
    }
    // The oldest message that does not fit any more: only its end, if there is room for some words.
    const room = max - head.length - (body ? body.length + 3 : 0);
    if (room > 20) body = '…' + tail(part, room - 1) + (body ? ' | ' + body : '');
    break;
  }
  return head + body;
}

export const journalText = (lines: TranscriptLine[]) =>
  lastMessages(lines, 'Talk ended without a note. Last messages: ', JOURNAL_MAX);
export const eventText = (lines: TranscriptLine[]) =>
  lastMessages(lines, 'While Ibis was away, the kid wrote: ', EVENT_MAX);

// A message of a talk: kid or Ibis. A deleted profile (no folder any more) gets no new folder.
export function record(kidId: string, talk: string, from: TranscriptFrom, text: string): Promise<void> {
  const line: TranscriptLine = {
    at: new Date().toISOString(),
    n: ++lastNumber,
    talk,
    from,
    text: String(text).slice(0, 500),
  };
  return inTurn(kidId, async () => {
    try {
      await fs.access(kidFolder(kidId));
    } catch {
      return;
    }
    await appendDurable(fileOf(kidId), JSON.stringify(line) + '\n');
  });
}

// Ibis wrote its note for this talk. It covers all of Ibis' own lines, and the kid's and app's lines up to
// number `seenUntil` (currentNumber() when the note's turn was sent; default: all). Anything later stays.
export function forget(kidId: string, talk: string, seenUntil?: number): Promise<void> {
  const covered = (l: TranscriptLine) =>
    l.talk === talk && (l.from === 'ibis' || seenUntil === undefined || (l.n ?? 0) <= seenUntil);
  return inTurn(kidId, async () => {
    const lines = await readLines(kidId);
    if (lines.some(covered))
      await keepLines(
        kidId,
        lines.filter((l) => !covered(l)),
      );
  });
}

// Resolves when every change asked for so far is written (for tests, and for code that must read after a write).
export function settled(kidId: string): Promise<void> {
  return inTurn(kidId, async () => {});
}

// A talk ended without a note (or, without `talk`, every talk left from the last run):
// the app writes the last messages into the journal itself, one entry per talk, then forgets them.
// Each talk on its own: if writing one fails, its lines stay for the next try, the others are done.
// Returns how many talks were kept (as a journal entry or an event).
export function toJournal(kidId: string, talk?: string): Promise<number> {
  return inTurn(kidId, async () => {
    const lines = await readLines(kidId);
    const mine = talk ? lines.filter((l) => l.talk === talk) : lines;
    if (!mine.length) return 0;
    const done = new Set<string>();
    let saved = 0;
    for (const t of new Set(mine.map((l) => l.talk))) {
      try {
        if (
          await keepTalk(
            kidId,
            mine.filter((l) => l.talk === t),
          )
        )
          saved++;
        done.add(t);
      } catch {
        /* stays in the file */
      }
    }
    await keepLines(
      kidId,
      lines.filter((l) => !done.has(l.talk)),
    );
    return saved;
  });
}

// One talk without a note: app events go back to events.jsonl; what the kid and Ibis said goes into the
// journal, or becomes an event when Ibis never answered. Returns false for a talk with nothing worth keeping.
async function keepTalk(kidId: string, of: TranscriptLine[]): Promise<boolean> {
  for (const l of of) if (l.from === 'app') await eventLog.requeue(kidId, l.text);
  const said = of.filter((l) => l.from !== 'app');
  const kid = said.filter((l) => l.from === 'kid');
  if (!kid.length) return of.some((l) => l.from === 'app'); // only a greeting
  if (said.some((l) => l.from === 'ibis')) await appendJournal(kidId, { kind: 'talk', text: journalText(said) });
  else await eventLog.requeue(kidId, eventText(kid));
  return true;
}

export const transcriptFile = fileOf;
