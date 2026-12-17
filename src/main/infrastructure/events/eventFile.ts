import fs from 'node:fs/promises';
import path from 'node:path';

import type { IbisEvent } from '../../application/abstractions/IIbisEvents.ts';
import { EVENT_TEXT_CHARS } from '../../domain/DomainEvent.ts';
import { appendLine, parseLines } from '../persistence/jsonLines.ts';
import { eventsLock, kidFolder, locked, writeFileAtomic } from '../persistence/storage.ts';
import { appLogger } from '../system/SwitchableLogger.ts';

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

// Why it throws: the caller keeps its data until the event is safe (`keepTalk` in transcriptRules.ts keeps a talk).
export async function saveEvent(kidId: string, text: string): Promise<void> {
  if (sink?.(kidId, String(text).slice(0, EVENT_TEXT_CHARS))) return;
  const file = path.join(kidFolder(kidId), 'events.jsonl');
  const line = { at: new Date().toISOString(), text: String(text).slice(0, EVENT_TEXT_CHARS) };
  await locked(eventsLock(kidId), () => appendLine(file, line));
}

const eventFiles = (kidId: string) => {
  const folder = kidFolder(kidId);
  // Why events.taking.jsonl: versions up to 1.0.0-alpha.5 moved events there while taking them, and a crash left it.
  return { file: path.join(folder, 'events.jsonl'), leftover: path.join(folder, 'events.taking.jsonl') };
};

function isIbisEvent(value: unknown): value is IbisEvent {
  if (typeof value !== 'object' || value === null) return false;
  const { at, text } = value as Record<string, unknown>;
  return typeof at === 'string' && typeof text === 'string';
}

async function readEventFile(file: string): Promise<IbisEvent[]> {
  try {
    if (!(await fs.lstat(file)).isFile()) {
      appLogger.warn('events', 'events.notAFile', { file });
      return [];
    }
    return parseLines<unknown>(await fs.readFile(file, 'utf8')).filter(isIbisEvent);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
}

const readAll = async (kidId: string): Promise<IbisEvent[]> => {
  const { file, leftover } = eventFiles(kidId);
  return [...(await readEventFile(leftover)), ...(await readEventFile(file))];
};

// Why it never throws: an overview without events is better than none.
export async function peekEvents(kidId: string): Promise<IbisEvent[]> {
  return locked(eventsLock(kidId), async () => {
    try {
      return await readAll(kidId);
    } catch (e) {
      appLogger.error('events', 'events.notRead', { kid: kidId }, e);
      return [];
    }
  });
}

const sameEvent = (a: IbisEvent, b: IbisEvent) => a.at === b.at && a.text === b.text;

function withoutHandedOver(all: IbisEvent[], handedOver: IbisEvent[]): IbisEvent[] {
  const left = [...handedOver];
  return all.filter((e) => {
    const at = left.findIndex((h) => sameEvent(h, e));
    if (at < 0) return true;
    left.splice(at, 1);
    return false;
  });
}

// Why under the lock and by value: an event added after the peek is kept, and two talks that got the same events
// remove each of them only once.
export async function dropEvents(kidId: string, handedOver: IbisEvent[]): Promise<void> {
  if (!handedOver.length) return;
  const { file, leftover } = eventFiles(kidId);
  await locked(eventsLock(kidId), async () => {
    const rest = withoutHandedOver(await readAll(kidId), handedOver);
    if (await isFileOrMissing(file)) {
      if (rest.length) await writeFileAtomic(file, rest.map((e) => JSON.stringify(e) + '\n').join(''), 'only-last');
      else await fs.rm(file, { force: true });
    }
    await removeFile(leftover).catch((e) => appLogger.error('events', 'events.leftover.notRemoved', { kid: kidId }, e));
  });
}

async function isFileOrMissing(file: string): Promise<boolean> {
  try {
    return (await fs.lstat(file)).isFile();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return true;
    throw e;
  }
}

async function removeFile(file: string): Promise<void> {
  if (await isFileOrMissing(file)) await fs.rm(file, { force: true });
}
