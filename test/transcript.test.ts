// transcript.test.ts – What was said in a talk is written down at once, and reaches the journal
// even when the talk ends without a note (app closed, crashed, Claude did not answer).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-transcript-'));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const learning = {
  ...(await import('../src/main/infrastructure/events/eventFile.ts')),
  ...(await import('../src/main/infrastructure/ibis/FileJournal.ts')),
  ...(await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
  ...(await import('../src/main/infrastructure/system/ids.ts')),
};
const transcript = await import('../src/main/infrastructure/ibis/transcript.ts');

const storage = await import('../src/main/infrastructure/persistence/storage.ts');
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
  await assert.rejects(fs.access(transcript.transcriptFile(kid))); // nothing left: no file
});

test('a talk without a note goes into the journal, word for word, one entry per talk', async () => {
  const kid = await makeKid();
  await transcript.record(kid, 't1', 'ibis', 'Was ist dran?');
  await transcript.record(kid, 't1', 'kid', 'Franz Wörter');
  await transcript.record(kid, 't2', 'ibis', 'Gerne.');
  await transcript.record(kid, 't2', 'kid', 'Noch da?');
  await transcript.record(kid, 't3', 'ibis', 'Hallo Kim!'); // only the greeting: not worth an entry
  assert.equal(await transcript.toJournal(kid, 't1'), 1);
  assert.deepEqual(
    (await linesOf(kid)).map((l) => l.talk),
    ['t2', 't2', 't3'],
  ); // only that talk
  assert.equal(await transcript.toJournal(kid), 1); // app start: all that is left
  const journal = await learning.readJournal(kid);
  assert.deepEqual(
    journal.map((j) => j.kind),
    ['talk', 'talk'],
  );
  assert.equal(journal[0].text, 'Talk ended without a note. Last messages: Ibis: Was ist dran? | Kind: Franz Wörter');
  assert.match(journal[1].text, /Kind: Noch da\?$/);
  assert.equal(await transcript.toJournal(kid), 0); // twice is fine
  await assert.rejects(fs.access(transcript.transcriptFile(kid))); // the greeting-only talk is gone too
});

test("a note covers Ibis' lines and what Claude had seen of the kid when its turn started", async () => {
  const kid = await makeKid();
  const seen = transcript.record(kid, 't1', 'kid', 'gesehen');
  const turnSent = transcript.currentNumber(); // the turn is sent right after the message, in the same millisecond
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
  assert.deepEqual(await learning.readJournal(kid), []);
  assert.deepEqual(
    (await learning.takeEvents(kid)).map((e) => e.text),
    ['While Ibis was away, the kid wrote: Kind: Hallo? | Kind: Bist du da?'],
  );
});

test('the event keeps the newest messages within its 300 characters', () => {
  const lines = ['A', 'B', 'C'].map((x) => ({ at: '', talk: 't', from: 'kid' as const, text: x.repeat(120) }));
  const text = transcript.eventText(lines);
  assert.ok(text.length <= 300);
  assert.match(text, /C{120}$/);
});

test('a deleted profile gets no new folder', async () => {
  const kid = newKid(); // no folder
  await transcript.record(kid, 't1', 'kid', 'noch unterwegs');
  await assert.rejects(fs.access(storage.kidFolder(kid)));
});

test('a long talk keeps its newest messages, within one journal entry', () => {
  const lines = Array.from({ length: 40 }, (_, i) => ({
    at: '',
    talk: 't',
    from: (i % 2 ? 'kid' : 'ibis') as 'kid' | 'ibis',
    text: `Nachricht ${i} mit etwas mehr Text`,
  }));
  const text = transcript.journalText(lines);
  assert.ok(text.length <= 500);
  assert.match(text, /Nachricht 39 mit etwas mehr Text$/);
  assert.doesNotMatch(text, /Nachricht 0 /);
  const emoji = transcript.journalText([{ at: '', talk: 't', from: 'kid', text: '🦉'.repeat(400) }]);
  assert.ok(emoji.length <= 500);
  assert.doesNotMatch(emoji, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/); // no emoji cut in half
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
  assert.match((await learning.readJournal(kid))[0].text, /Kind: ok$/);
  assert.equal(await transcript.toJournal(await makeKid()), 0); // no file at all
});

test('app events that no note covers go back to events.jsonl', async () => {
  const kid = await makeKid();
  await transcript.record(kid, 't1', 'ibis', 'Hallo!');
  await transcript.record(kid, 't1', 'app', 'Kid added exam "Franz" on 2026-12-04');
  assert.equal(await transcript.toJournal(kid), 1);
  assert.deepEqual(
    (await learning.takeEvents(kid)).map((e) => e.text),
    ['Kid added exam "Franz" on 2026-12-04'],
  );
  assert.deepEqual(await learning.readJournal(kid), []); // no kid message: no journal entry
});

test('when one talk cannot be written, only that talk stays in the file', async () => {
  const kid = await makeKid();
  await transcript.record(kid, 't1', 'ibis', 'Hallo!');
  await transcript.record(kid, 't1', 'kid', 'Mathe bitte');
  await transcript.record(kid, 't2', 'kid', 'Bist du da?'); // Ibis never answered: becomes an event
  await fs.mkdir(path.join(storage.kidFolder(kid), 'events.jsonl')); // writing events fails
  assert.equal(await transcript.toJournal(kid), 1);
  assert.deepEqual(
    (await linesOf(kid)).map((l) => l.talk),
    ['t2'],
  );
  assert.equal((await learning.readJournal(kid)).length, 1);
});
