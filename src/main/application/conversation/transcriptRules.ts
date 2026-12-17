import { EVENT_TEXT_CHARS } from '../../domain/DomainEvent.ts';
import type { IConversationEvents } from '../abstractions/IConversationEvents.ts';
import type { IJournal } from '../abstractions/IJournal.ts';
import { JOURNAL_TEXT_CHARS } from '../abstractions/IJournal.ts';
import type { ITranscript, TranscriptLine } from '../abstractions/ITranscript.ts';

const LABEL = { kid: 'Kind', ibis: 'Ibis', app: 'App' };
const MIN_CUT_ROOM = 20;

export type TranscriptPorts = {
  transcript: ITranscript;
  journal: Pick<IJournal, 'append'>;
  events: Pick<IConversationEvents, 'requeue'>;
};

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
    if (room > MIN_CUT_ROOM) body = '…' + tail(part, room - 1) + (body ? ' | ' + body : '');
    break;
  }
  return head + body;
}

// Why these limits: the journal and the event file cut a longer text.
export const journalText = (lines: TranscriptLine[]) =>
  lastMessages(lines, 'Talk ended without a note. Last messages: ', JOURNAL_TEXT_CHARS);
export const awayText = (lines: TranscriptLine[]) =>
  lastMessages(lines, 'While Ibis was away, the kid wrote: ', EVENT_TEXT_CHARS);

export function withoutCovered(lines: TranscriptLine[], talk: string, seenUntil?: number): TranscriptLine[] | null {
  const covered = (l: TranscriptLine) =>
    l.talk === talk && (l.from === 'ibis' || seenUntil === undefined || (l.n ?? 0) <= seenUntil);
  return lines.some(covered) ? lines.filter((l) => !covered(l)) : null;
}

export async function toJournal(ports: TranscriptPorts, kidId: string, talk?: string): Promise<number> {
  let saved = 0;
  await ports.transcript.change(kidId, async (lines) => {
    const mine = talk ? lines.filter((l) => l.talk === talk) : lines;
    if (!mine.length) return null;
    const done = new Set<string>();
    for (const t of new Set(mine.map((l) => l.talk))) {
      try {
        if (
          await keepTalk(
            ports,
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
    return lines.filter((l) => !done.has(l.talk));
  });
  return saved;
}

async function keepTalk(ports: TranscriptPorts, kidId: string, of: TranscriptLine[]): Promise<boolean> {
  // Why: app events no note covers go back to events.jsonl, so the next talk still hears them.
  for (const l of of) if (l.from === 'app') await ports.events.requeue(kidId, l.text);
  const said = of.filter((l) => l.from !== 'app');
  const kid = said.filter((l) => l.from === 'kid');
  // Why: a greeting alone is not worth a journal entry.
  if (!kid.length) return of.some((l) => l.from === 'app');
  // Why: when Ibis never answered, it becomes an event: Ibis has not heard it yet, and an event does not push
  // Ibis' notes out of the journal it reads (the last 10).
  if (said.some((l) => l.from === 'ibis')) await ports.journal.append(kidId, { kind: 'talk', text: journalText(said) });
  else await ports.events.requeue(kidId, awayText(kid));
  return true;
}
