// eventFile.ts – Events Ibis has not heard about yet: "the kid added an exam" … taken by the next conversation.
//   events.jsonl         new events
//   events.taking.jsonl  events being taken right now; a crash leaves them here for the next take
import fs from 'node:fs/promises';
import path from 'node:path';

import type { IbisEvent } from '../../application/abstractions/IEventLog.ts';
import { appendLine, parseLines } from '../persistence/jsonLines.ts';
import { appendDurable, eventsLock, kidFolder, locked } from '../persistence/storage.ts';

// If Ibis is talking right now, the host takes the event at once (it returns true).
// Otherwise the event is written to events.jsonl and the next conversation reads it.
type EventSink = (kidId: string, text: string) => boolean;
let sink: EventSink | null = null;
export function setEventSink(fn: EventSink | null): void {
  sink = fn;
}

// Never throws: an event only tells Ibis what happened. The change itself is saved already, so a full disk
// or a profile deleted meanwhile must not turn it into a failed change.
export async function pushEvent(kidId: string, text: string): Promise<void> {
  try {
    await saveEvent(kidId, text);
  } catch (e) {
    console.error('[events] not saved', e);
  }
}

// The same, but throws when the event could not be saved: for a caller that keeps its data until the
// event is safe (ibis/transcript.ts keeps a talk in its file).
export async function saveEvent(kidId: string, text: string): Promise<void> {
  if (sink?.(kidId, String(text).slice(0, 300))) return;
  const file = path.join(kidFolder(kidId), 'events.jsonl');
  const line = { at: new Date().toISOString(), text: String(text).slice(0, 300) };
  await locked(eventsLock(kidId), () => appendLine(file, line));
}

// Returns the events and removes them, so each event reaches Ibis once. The new events are moved to
// events.taking.jsonl first, so an event added meanwhile goes into a new events.jsonl. A file is removed only
// after it was read: a crash or a broken file leaves the events on disk for the next take. Never throws.
export async function takeEvents(kidId: string): Promise<IbisEvent[]> {
  const folder = kidFolder(kidId);
  const file = path.join(folder, 'events.jsonl');
  const taking = path.join(folder, 'events.taking.jsonl');
  return locked(eventsLock(kidId), async () => {
    try {
      await moveToTaking(file, taking);
      let text = '';
      try {
        text = await fs.readFile(taking, 'utf8');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      }
      await fs.rm(taking, { force: true }).catch((e) => console.error('[events] taken but not removed', e));
      return parseLines<IbisEvent>(text);
    } catch (e) {
      console.error('[events] not taken', e);
      return [];
    }
  });
}

// A take that crashed left events.taking.jsonl: the new events are added after the old ones, then removed.
async function moveToTaking(file: string, taking: string): Promise<void> {
  try {
    if (!(await fs.lstat(file)).isFile()) {
      console.error('[events] not a file, left alone:', file);
      return;
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw e;
  }
  try {
    await fs.lstat(taking);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    await fs.rename(file, taking);
    return;
  }
  await appendDurable(taking, '\n' + (await fs.readFile(file, 'utf8')));
  await fs.rm(file);
}
