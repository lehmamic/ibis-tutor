import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-transcript-');
const { takeEvents } = await import('../../../../test/helpers/events.ts');
const { readJournal } = await import('./FileJournal.ts');
const { transcriptFile } = await import('./FileTranscript.ts');
const { toJournal, withoutCovered } = await import('../../application/conversation/transcriptRules.ts');
const { fileConversationPorts } = await import('../../../../test/helpers/conversationPorts.ts');
const storage = await import('../persistence/storage.ts');
const ports = fileConversationPorts();
const transcript = {
  record: (kid: string, talk: string, from: 'kid' | 'ibis' | 'app', text: string) =>
    ports.transcript.record(kid, talk, from, text),
  forget: (kid: string, talk: string, seenUntil?: number) =>
    ports.transcript.change(kid, async (lines) => withoutCovered(lines, talk, seenUntil)),
  toJournal: (kid: string, talk?: string) => toJournal(ports, kid, talk),
  currentNumber: () => ports.transcript.lastNumber(),
  transcriptFile,
};
let n = 0;
const newKid = () => {
  const id = 'kid-' + n++;
  return id;
};
const makeKid = async () => {
  const id = newKid();
  await fs.mkdir(storage.kidFolder(id), { recursive: true });
  return id;
};
const linesOf = async (kid: string) => {
  try {
    return (await fs.readFile(transcript.transcriptFile(kid), 'utf8'))
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
  } catch {
    return [];
  }
};

test('every message is written down at once, in order', async () => {
  const kid = await makeKid();
  await Promise.all([
    transcript.record(kid, 't1', 'ibis', 'Hallo!'),
    transcript.record(kid, 't1', 'kid', 'Morgen ist Prüfung'),
  ]);
  assert.deepEqual(
    (await linesOf(kid)).map((l) => [l.talk, l.from, l.text]),
    [
      ['t1', 'ibis', 'Hallo!'],
      ['t1', 'kid', 'Morgen ist Prüfung'],
    ],
  );
});

test('a note makes the lines of its talk go away, other talks stay', async () => {
  const kid = await makeKid();
  await transcript.record(kid, 't1', 'kid', 'alt');
  await transcript.record(kid, 't2', 'kid', 'neu');
  await transcript.forget(kid, 't1');
  assert.deepEqual(
    (await linesOf(kid)).map((l) => l.text),
    ['neu'],
  );
  await transcript.forget(kid, 't2');
  await assert.rejects(fs.access(transcript.transcriptFile(kid)));
});

test('a talk without a note goes into the journal, word for word, one entry per talk', async () => {
  const kid = await makeKid();
  await transcript.record(kid, 't1', 'ibis', 'Was ist dran?');
  await transcript.record(kid, 't1', 'kid', 'Franz Wörter');
  await transcript.record(kid, 't2', 'ibis', 'Gerne.');
  await transcript.record(kid, 't2', 'kid', 'Noch da?');
  await transcript.record(kid, 't3', 'ibis', 'Hallo Kim!');
  assert.equal(await transcript.toJournal(kid, 't1'), 1);
  assert.deepEqual(
    (await linesOf(kid)).map((l) => l.talk),
    ['t2', 't2', 't3'],
  );
  assert.equal(await transcript.toJournal(kid), 1);
  const journal = await readJournal(kid);
  assert.deepEqual(
    journal.map((j) => j.kind),
    ['talk', 'talk'],
  );
  assert.equal(journal[0].text, 'Talk ended without a note. Last messages: Ibis: Was ist dran? | Kind: Franz Wörter');
  assert.match(journal[1].text, /Kind: Noch da\?$/);
  assert.equal(await transcript.toJournal(kid), 0);
  await assert.rejects(fs.access(transcript.transcriptFile(kid)));
});

test("a note covers Ibis' lines and what Claude had seen of the kid when its turn started", async () => {
  const kid = await makeKid();
  const seen = transcript.record(kid, 't1', 'kid', 'gesehen');
  // Why: the turn is sent right after the message, in the same millisecond.
  const turnSent = transcript.currentNumber();
  const later = transcript.record(kid, 't1', 'kid', 'später getippt');
  await Promise.all([seen, later]);
  await transcript.record(kid, 't1', 'ibis', 'Antwort in der Notiz-Runde');
  await transcript.forget(kid, 't1', turnSent);
  assert.deepEqual(
    (await linesOf(kid)).map((l) => l.text),
    ['später getippt'],
  );
});

test('a talk in which Ibis never answered becomes an event, not a journal entry', async () => {
  const kid = await makeKid();
  await transcript.record(kid, 't1', 'kid', 'Hallo?');
  await transcript.record(kid, 't1', 'kid', 'Bist du da?');
  assert.equal(await transcript.toJournal(kid), 1);
  assert.deepEqual(await readJournal(kid), []);
  assert.deepEqual(
    (await takeEvents(kid)).map((e) => e.text),
    ['While Ibis was away, the kid wrote: Kind: Hallo? | Kind: Bist du da?'],
  );
});

test('a deleted profile gets no new folder', async () => {
  const kid = newKid();
  await transcript.record(kid, 't1', 'kid', 'noch unterwegs');
  await assert.rejects(fs.access(storage.kidFolder(kid)));
});

test('a broken file or broken lines never crash', async () => {
  const kid = await makeKid();
  await fs.mkdir(path.dirname(transcript.transcriptFile(kid)), { recursive: true });
  await fs.writeFile(
    transcript.transcriptFile(kid),
    '{ kaputt\n' +
      JSON.stringify({ at: '', talk: 't1', from: 'ibis', text: 'Hallo' }) +
      '\n' +
      JSON.stringify({ at: '', talk: 't1', from: 'kid', text: 'ok' }) +
      '\n[1,2]\n',
  );
  assert.equal(await transcript.toJournal(kid), 1);
  assert.match((await readJournal(kid))[0].text, /Kind: ok$/);
  assert.equal(await transcript.toJournal(await makeKid()), 0);
});

test('app events that no note covers go back to events.jsonl', async () => {
  const kid = await makeKid();
  await transcript.record(kid, 't1', 'ibis', 'Hallo!');
  await transcript.record(kid, 't1', 'app', 'Kid added exam "Franz" on 2026-12-04');
  assert.equal(await transcript.toJournal(kid), 1);
  assert.deepEqual(
    (await takeEvents(kid)).map((e) => e.text),
    ['Kid added exam "Franz" on 2026-12-04'],
  );
  assert.deepEqual(await readJournal(kid), []);
});

test('when one talk cannot be written, only that talk stays in the file', async () => {
  const kid = await makeKid();
  await transcript.record(kid, 't1', 'ibis', 'Hallo!');
  await transcript.record(kid, 't1', 'kid', 'Mathe bitte');
  await transcript.record(kid, 't2', 'kid', 'Bist du da?');
  // Why: a folder in place of events.jsonl makes writing events fail.
  await fs.mkdir(path.join(storage.kidFolder(kid), 'events.jsonl'));
  assert.equal(await transcript.toJournal(kid), 1);
  assert.deepEqual(
    (await linesOf(kid)).map((l) => l.talk),
    ['t2'],
  );
  assert.equal((await readJournal(kid)).length, 1);
});
