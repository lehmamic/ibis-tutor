import fs from 'node:fs/promises';
import path from 'node:path';

import { eventLog } from '../events/JsonlEventLog.ts';
import { appendDurable, kidFolder, writeFileAtomic } from '../persistence/storage.ts';
import { appendJournal } from './FileJournal.ts';

export type TranscriptFrom = 'kid' | 'ibis' | 'app';
export type TranscriptLine = { at: string; n?: number; talk: string; from: TranscriptFrom; text: string };

// Why a counter, not the clock: only it surely goes up, so "what had Claude seen" is exact.
// One app run is enough: a note covers only its own talk, and a talk never outlives the app run.
let lastNumber = 0;
export const currentNumber = (): number => lastNumber;

// Why: the same limits as appendJournal and saveEvent (events/eventFile.ts), which would cut a longer text.
const JOURNAL_MAX = 500;
const EVENT_MAX = 300;
const LABEL = { kid: 'Kind', ibis: 'Ibis', app: 'App' };

const fileOf = (kidId: string) => path.join(kidFolder(kidId), 'tutor', 'talk.jsonl');

// Why: changes to one kid's file run one after the other, so an append never gets lost in a rewrite.
const queues = new Map<string, Promise<unknown>>();
function inTurn<T>(kidId: string, work: () => Promise<T>): Promise<T> {
  const next = (queues.get(kidId) ?? Promise.resolve()).then(work, work);
  // Why silent: the caller gets `next` and handles its error; the queue only must not stop.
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
      // Why: a line cut off by a crash is skipped, so the rest of the file still counts.
    }
  }
  return out;
}

async function keepLines(kidId: string, lines: TranscriptLine[]): Promise<void> {
  const file = fileOf(kidId);
  if (!lines.length) {
    await fs.rm(file, { force: true });
    return;
  }
  await writeFileAtomic(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
}

// Why: Array.from, so an emoji is never cut in half.
function tail(text: string, max: number): string {
  const chars = Array.from(text);
  let out = '';
  for (let i = chars.length - 1; i >= 0 && out.length + chars[i].length <= max; i--) out = chars[i] + out;
  return out;
}

function lastMessages(lines: TranscriptLine[], head: string, max: number): string {
  let body = '';
  for (const l of [...lines].reverse()) {
    const part = `${LABEL[l.from]}: ${l.text.replace(/\s+/g, ' ').trim()}`;
    const joined = body ? part + ' | ' + body : part;
    if (head.length + joined.length <= max) {
      body = joined;
      continue;
    }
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

export function record(kidId: string, talk: string, from: TranscriptFrom, text: string): Promise<void> {
  const line: TranscriptLine = {
    at: new Date().toISOString(),
    n: ++lastNumber,
    talk,
    from,
    text: String(text).slice(0, 500),
  };
  return inTurn(kidId, async () => {
    // Why: a deleted profile (no folder any more) must not get a new folder.
    try {
      await fs.access(kidFolder(kidId));
    } catch {
      return;
    }
    await appendDurable(fileOf(kidId), JSON.stringify(line) + '\n');
  });
}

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

export function settled(kidId: string): Promise<void> {
  return inTurn(kidId, async () => {});
}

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
        // Why: a talk that failed keeps its lines for the next try; the others are still done.
      }
    }
    // Why: the journal is written before the lines go away: a crash in between can write an entry twice,
    // but never lose one.
    await keepLines(
      kidId,
      lines.filter((l) => !done.has(l.talk)),
    );
    return saved;
  });
}

async function keepTalk(kidId: string, of: TranscriptLine[]): Promise<boolean> {
  // Why: app events no note covers go back to events.jsonl, so the next talk still hears them.
  for (const l of of) if (l.from === 'app') await eventLog.requeue(kidId, l.text);
  const said = of.filter((l) => l.from !== 'app');
  const kid = said.filter((l) => l.from === 'kid');
  // Why: a greeting alone is not worth a journal entry.
  if (!kid.length) return of.some((l) => l.from === 'app');
  // Why: when Ibis never answered, it becomes an event: Ibis has not heard it yet, and an event does not push
  // Ibis' notes out of the journal it reads (the last 10).
  if (said.some((l) => l.from === 'ibis')) await appendJournal(kidId, { kind: 'talk', text: journalText(said) });
  else await eventLog.requeue(kidId, eventText(kid));
  return true;
}

export const transcriptFile = fileOf;
