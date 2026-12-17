import fs from 'node:fs/promises';
import path from 'node:path';

import type {
  ITranscript,
  TranscriptChange,
  TranscriptFrom,
  TranscriptLine,
} from '../../application/abstractions/ITranscript.ts';
import { appendDurable, kidFolder, writeFileAtomic } from '../persistence/storage.ts';

const LINE_CHARS = 500;

// Why a counter, not the clock: only it surely goes up, so "what had Claude seen" is exact.
// One app run is enough: a note covers only its own talk, and a talk never outlives the app run.
let lastNumber = 0;

export const transcriptFile = (kidId: string) => path.join(kidFolder(kidId), 'tutor', 'talk.jsonl');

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
    text = await fs.readFile(transcriptFile(kidId), 'utf8');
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
  const file = transcriptFile(kidId);
  if (!lines.length) {
    await fs.rm(file, { force: true });
    return;
  }
  await writeFileAtomic(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
}

export class FileTranscript implements ITranscript {
  lastNumber(): number {
    return lastNumber;
  }

  record(kidId: string, talk: string, from: TranscriptFrom, text: string): Promise<void> {
    const line: TranscriptLine = {
      at: new Date().toISOString(),
      n: ++lastNumber,
      talk,
      from,
      text: String(text).slice(0, LINE_CHARS),
    };
    return inTurn(kidId, async () => {
      // Why: a deleted profile (no folder any more) must not get a new folder.
      try {
        await fs.access(kidFolder(kidId));
      } catch {
        return;
      }
      await appendDurable(transcriptFile(kidId), JSON.stringify(line) + '\n');
    });
  }

  change(kidId: string, change: TranscriptChange): Promise<void> {
    return inTurn(kidId, async () => {
      const kept = await change(await readLines(kidId));
      if (kept) await keepLines(kidId, kept);
    });
  }

  settled(kidId: string): Promise<void> {
    return inTurn(kidId, async () => {});
  }
}

export const fileTranscript = new FileTranscript();
