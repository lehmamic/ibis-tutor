import fs from 'node:fs/promises';
import path from 'node:path';

import type { IbisEvent } from '../../application/abstractions/IIbisEvents.ts';
import { appendLine, parseLines } from '../persistence/jsonLines.ts';
import { appendDurable, eventsLock, kidFolder, locked } from '../persistence/storage.ts';
import { appLogger } from '../system/SwitchableLogger.ts';

const MAX_EVENT_LENGTH = 300;

type EventSink = (kidId: string, text: string) => boolean;
let sink: EventSink | null = null;
export function setEventSink(fn: EventSink | null): void {
  sink = fn;
}

// Why it never throws: the change itself is saved already, so a full disk or a profile deleted meanwhile
// must not turn it into a failed change.
export async function pushEvent(kidId: string, text: string): Promise<void> {
  try {
    await saveEvent(kidId, text);
  } catch (e) {
    appLogger.error('events', 'event.notSaved', { kid: kidId }, e);
  }
}

// Why it throws: the caller keeps its data until the event is safe (ibis/transcript.ts keeps a talk in its file).
export async function saveEvent(kidId: string, text: string): Promise<void> {
  if (sink?.(kidId, String(text).slice(0, MAX_EVENT_LENGTH))) return;
  const file = path.join(kidFolder(kidId), 'events.jsonl');
  const line = { at: new Date().toISOString(), text: String(text).slice(0, MAX_EVENT_LENGTH) };
  await locked(eventsLock(kidId), () => appendLine(file, line));
}

// Why the move to events.taking.jsonl: an event added meanwhile goes into a new events.jsonl, and a file is
// removed only after it was read, so a crash or a broken file leaves the events on disk for the next take.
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
      await fs
        .rm(taking, { force: true })
        .catch((e) => appLogger.error('events', 'events.taken.notRemoved', { kid: kidId }, e));
      return parseLines<IbisEvent>(text);
    } catch (e) {
      appLogger.error('events', 'events.notTaken', { kid: kidId }, e);
      return [];
    }
  });
}

// Why append instead of rename: a take that crashed left events.taking.jsonl, whose events must not be lost.
async function moveToTaking(file: string, taking: string): Promise<void> {
  try {
    if (!(await fs.lstat(file)).isFile()) {
      appLogger.warn('events', 'events.notAFile', { file });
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
