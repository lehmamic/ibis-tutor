import assert from 'node:assert/strict';
import { test } from 'node:test';

import { EVENT_TEXT_CHARS } from '../../domain/DomainEvent.ts';
import type { JournalEntry } from '../abstractions/IJournal.ts';
import { JOURNAL_TEXT_CHARS } from '../abstractions/IJournal.ts';
import type { ITranscript, TranscriptLine } from '../abstractions/ITranscript.ts';
import { awayText, journalText, toJournal, withoutCovered } from './transcriptRules.ts';

const line = (talk: string, from: TranscriptLine['from'], text: string, n = 0): TranscriptLine => ({
  at: '',
  n,
  talk,
  from,
  text,
});

function memory(lines: TranscriptLine[]) {
  const state = { lines, journal: [] as Omit<JournalEntry, 'at'>[], events: [] as string[], failEvents: false };
  const transcript: ITranscript = {
    record: async () => {},
    lastNumber: () => 0,
    settled: async () => {},
    change: async (_kid, change) => {
      const kept = await change([...state.lines]);
      if (kept) state.lines = kept;
    },
  };
  const ports = {
    transcript,
    journal: { append: async (_kid: string, entry: Omit<JournalEntry, 'at'>) => void state.journal.push(entry) },
    events: {
      requeue: async (_kid: string, text: string) => {
        if (state.failEvents) throw new Error('disk full');
        state.events.push(text);
      },
    },
  };
  return { state, ports };
}

test('the event keeps the newest messages within the event length', () => {
  const lines = ['A', 'B', 'C'].map((x) => line('t', 'kid', x.repeat(120)));
  const text = awayText(lines);
  assert.ok(text.length <= EVENT_TEXT_CHARS);
  assert.match(text, /C{120}$/);
});

test('a long talk keeps its newest messages, within one journal entry', () => {
  const lines = Array.from({ length: 40 }, (_, i) =>
    line('t', i % 2 ? 'kid' : 'ibis', `Nachricht ${i} mit etwas mehr Text`),
  );
  const text = journalText(lines);
  assert.ok(text.length <= JOURNAL_TEXT_CHARS);
  assert.match(text, /Nachricht 39 mit etwas mehr Text$/);
  assert.doesNotMatch(text, /Nachricht 0 /);
  const emoji = journalText([line('t', 'kid', '🦉'.repeat(400))]);
  assert.ok(emoji.length <= JOURNAL_TEXT_CHARS);
  assert.doesNotMatch(emoji, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
});

test("a note covers Ibis' lines and the kid's lines Claude had seen, of its own talk only", () => {
  const lines = [line('t1', 'kid', 'gesehen', 1), line('t1', 'kid', 'später', 2), line('t1', 'ibis', 'ok', 3)];
  assert.deepEqual(
    withoutCovered(lines, 't1', 1)?.map((l) => l.text),
    ['später'],
  );
  assert.deepEqual(withoutCovered(lines, 't1'), []);
  assert.equal(withoutCovered(lines, 't2'), null);
});

test('without a note, a talk goes into the journal, a talk Ibis never answered back to the events', async () => {
  const { state, ports } = memory([
    line('t1', 'ibis', 'Was ist dran?'),
    line('t1', 'kid', 'Franz'),
    line('t2', 'kid', 'Hallo?'),
    line('t3', 'ibis', 'Hallo Kim!'),
    line('t4', 'app', 'Kid added exam'),
  ]);
  assert.equal(await toJournal(ports, 'kim'), 3);
  assert.deepEqual(state.journal, [
    { kind: 'talk', text: 'Talk ended without a note. Last messages: Ibis: Was ist dran? | Kind: Franz' },
  ]);
  assert.deepEqual(state.events, ['While Ibis was away, the kid wrote: Kind: Hallo?', 'Kid added exam']);
  assert.deepEqual(state.lines, []);
});

test('a talk that cannot be kept stays for the next try; only the given talk is handed over', async () => {
  const { state, ports } = memory([line('t1', 'kid', 'Hallo?'), line('t2', 'ibis', 'Hi'), line('t2', 'kid', 'Mathe')]);
  assert.equal(await toJournal(ports, 'kim', 't2'), 1);
  assert.deepEqual(
    state.lines.map((l) => l.talk),
    ['t1'],
  );
  state.failEvents = true;
  assert.equal(await toJournal(ports, 'kim'), 0);
  assert.deepEqual(
    state.lines.map((l) => l.talk),
    ['t1'],
  );
});
