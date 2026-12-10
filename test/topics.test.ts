// topics.test.ts – Topics of a subject: approved material gets one, the kid renames, merges and moves.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import type { Job, MaterialResult } from '../src/shared/views/material.ts';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-topics-'));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const jobs = await import('./fakes/jobs.ts');
const material = await import('./fakes/material.ts');
// A material entry as an upload makes it (the job is written by the test).
const addEntry = (kid: string, source: { source: 'file' | 'text'; file?: string; text?: string }, jobId: string) =>
  storage.locked(storage.practiceLock(kid), () => material.addEntryNow(kid, source, jobId));
const topics = {
  ...(await import('../src/main/infrastructure/content/topics.ts')),
  ...(await import('./fakes/material.ts')),
};
const kidTopics = await import('./fakes/kidTopics.ts');

const KID = 'kim-topics';
const result: MaterialResult = {
  summary: '',
  kind: 'textbook',
  words: [{ question: 'die Mutter', answer: 'la mère' }],
  stumblingBlocks: [],
  goals: [],
  tasks: [
    {
      topic: 'Familie',
      level: 1,
      kind: 'word',
      question: ['die Mutter'],
      solutions: ['la mère'],
      explain: '',
      hint: '',
    },
  ],
};
const inboxFile = (id: string) => path.join(storage.kidFolder(KID), 'inbox', id + '.json');

async function setUp() {
  await fs.rm(storage.kidFolder(KID), { recursive: true, force: true });
  await storage.writeKidFile(KID, 'profile.json', {
    id: KID,
    nickname: 'Kim',
    avatar: '🦉',
    age: 11,
    grade: '',
    goal: '',
    maxMinutes: 40,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-01-01',
  });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', level: 2, stumblingBlocks: [], material: 0 },
    { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', level: 2, stumblingBlocks: [], material: 0 },
  ]);
}
async function waitingJob(id: string, over: Partial<Job> = {}): Promise<string> {
  const entry = await addEntry(KID, { source: 'text', text: 'Familie' }, id);
  await storage.writeJson(inboxFile(id), {
    id,
    kind: 'material',
    materialId: entry.id,
    file: '',
    text: 'Familie',
    subjectId: 'fr',
    subject: 'Französisch',
    topics: ['Familie'],
    title: id,
    status: 'waiting',
    created: new Date().toISOString(),
    result,
    ...over,
  });
  return entry.id;
}
const read = <N extends 'topics.json' | 'tasks.json' | 'words.json'>(name: N) =>
  storage.readKidFile(KID, name, [] as never);
const entries = () => material.materialList(KID); // material with what its job knows

test('approved material gets the topic Claude suggested, a second one with that name reuses it', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Unité 2' });
  await jobs.decide(KID, 'job-1', true);
  const list = await read('topics.json');
  assert.equal(list.length, 1);
  assert.deepEqual(
    [list[0].subject, list[0].name, list[0].status, list[0].fromMaterial],
    ['fr', 'Unité 2', 'active', true],
  );
  assert.equal((await read('tasks.json'))[0].topicId, list[0].id);
  assert.equal((await read('words.json'))[0].topicId, list[0].id);
  assert.equal((await entries()).find((e) => e.id === m1)!.topicId, list[0].id);

  await waitingJob('job-2', { suggestedTopic: 'unité 2' }); // the same name, other case
  await jobs.decide(KID, 'job-2', true);
  assert.equal((await read('topics.json')).length, 1);

  // an existing topic Claude found is kept; without any name the material goes to «Bisheriger Stoff»
  await waitingJob('job-3', { topicId: list[0].id });
  await waitingJob('job-4', { topics: [] });
  await jobs.decide(KID, 'job-3', true);
  await jobs.decide(KID, 'job-4', true);
  assert.deepEqual(
    (await read('topics.json')).map((t) => t.name),
    ['Unité 2', topics.DEFAULT_TOPIC],
  );
});

test('a topic id from another subject is not taken', async () => {
  await setUp();
  const math = await kidTopics.addTopic(KID, 'ma', 'Brüche');
  await waitingJob('job-1', { topicId: math.id, suggestedTopic: 'Unité 3' });
  await jobs.decide(KID, 'job-1', true);
  const t = (await read('topics.json')).find((x) => x.subject === 'fr')!;
  assert.equal(t.name, 'Unité 3');
  assert.equal((await read('tasks.json'))[0].topicId, t.id);
});

test('the kid adds, renames and closes topics; names stay unique per subject', async () => {
  await setUp();
  const a = await kidTopics.addTopic(KID, 'ma', '  Dezimal  zahlen ');
  assert.equal(a.name, 'Dezimal zahlen');
  await assert.rejects(kidTopics.addTopic(KID, 'ma', 'dezimal zahlen'), /gibt es schon/);
  await assert.rejects(kidTopics.addTopic(KID, 'ma', '  '), /Namen/);
  await assert.rejects(kidTopics.addTopic(KID, 'xx', 'Brüche'), /Fach gibt es nicht/);
  await kidTopics.addTopic(KID, 'fr', 'Dezimal zahlen'); // another subject may have the same name
  const b = await kidTopics.addTopic(KID, 'ma', 'Brüche');
  await assert.rejects(kidTopics.updateTopic(KID, b.id, { name: 'Dezimal Zahlen' }), /gibt es schon/);
  const done = await kidTopics.updateTopic(KID, a.id, { name: 'Dezimalzahlen', status: 'done' });
  assert.deepEqual([done.name, done.status], ['Dezimalzahlen', 'done']);
  await assert.rejects(kidTopics.updateTopic(KID, '../x', { name: 'x' }), /gibt es nicht/);
});

test('moving material moves its words and tasks; merging moves everything and keeps the old topic as a pointer', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Unité 1' });
  await jobs.decide(KID, 'job-1', true);
  const [u1] = await read('topics.json');
  await kidTopics.updateTopic(KID, u1.id, { status: 'active' }); // the kid decided about it: it stays even when empty
  const u2 = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  const math = await kidTopics.addTopic(KID, 'ma', 'Brüche');

  await assert.rejects(kidTopics.moveMaterial(KID, m1, math.id), /anderen Fach/);
  await kidTopics.moveMaterial(KID, m1, u2.id);
  assert.equal((await entries()).find((e) => e.id === m1)!.topicId, u2.id);
  assert.equal((await read('tasks.json'))[0].topicId, u2.id);
  assert.equal((await read('words.json'))[0].topicId, u2.id);
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === 'job-1')!.topicId, u2.id);

  await assert.rejects(kidTopics.mergeTopic(KID, u2.id, math.id), /gleichen Fach/);
  await assert.rejects(kidTopics.mergeTopic(KID, u2.id, u2.id), /sich selbst/);
  await kidTopics.mergeTopic(KID, u2.id, u1.id);
  const after = await read('topics.json');
  assert.deepEqual(
    after
      .filter((t) => !t.mergedInto)
      .map((t) => t.name)
      .sort(),
    ['Brüche', 'Unité 1'],
  );
  assert.equal(after.find((t) => t.id === u2.id)!.mergedInto, u1.id); // the old id leads to the new topic
  assert.equal((await topics.findTopic(KID, u2.id))!.id, u1.id);
  await assert.rejects(kidTopics.addTopic(KID, 'fr', 'Unité 1'), /gibt es schon/);
  await kidTopics.addTopic(KID, 'fr', 'Unité 2'); // the merged name is free again
  assert.equal((await read('tasks.json'))[0].topicId, u1.id);
  assert.equal((await entries()).find((e) => e.id === m1)!.topicId, u1.id);
});

test('moving approved material to another subject takes the topic along by name', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Zahlen' });
  await jobs.decide(KID, 'job-1', true);
  await material.correctMaterial(KID, m1, { subject: 'ma' }, true);
  const math = (await read('topics.json')).find((t) => t.subject === 'ma')!;
  assert.equal(math.name, 'Zahlen');
  assert.equal((await read('tasks.json'))[0].topicId, math.id);
  assert.equal((await entries()).find((e) => e.id === m1)!.topicId, math.id);
});

test('a job that still holds a merged topic id lands in the topic it went into', async () => {
  await setUp();
  const a = await kidTopics.addTopic(KID, 'fr', 'Unité 1');
  const b = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  // Claude picked topic a while it read the material; the kid merges a into b before the approval
  await waitingJob('job-1', { topicId: a.id });
  await kidTopics.mergeTopic(KID, a.id, b.id);
  // the job file was retagged; a job still in memory with the old id resolves on approval as well
  const job = (await jobs.inbox(KID)).find((j) => j.id === 'job-1')!;
  assert.equal(job.topicId, b.id);
  await storage.writeJson(inboxFile('job-1'), { ...job, topicId: a.id });
  await jobs.decide(KID, 'job-1', true);
  assert.equal((await read('tasks.json'))[0].topicId, b.id);
  await jobs.checkExercises(KID, 'fr', a.id); // new exercises for the old id work too
});

test('material whose job file is gone shows as failed and cannot be changed', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Zahlen' });
  await jobs.decide(KID, 'job-1', true);
  await fs.rm(inboxFile('job-1')); // deleted by hand
  await assert.rejects(material.correctMaterial(KID, m1, { subject: 'ma' }, true), /fehlt/);
  assert.equal((await entries()).find((e) => e.id === m1)!.status, 'failed');
});

test('new exercises need a topic that still exists', async () => {
  await setUp();
  const t = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  await jobs.checkExercises(KID, 'fr', t.id);
  await assert.rejects(jobs.checkExercises(KID, 'fr', 'tp-gone'), /gibt es nicht mehr/);
  await assert.rejects(jobs.checkExercises(KID, 'ma', t.id), /gibt es nicht mehr/);
});

test('an open topic practice keeps its tasks when the topic is merged or its material moved', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Unité 1' });
  await jobs.decide(KID, 'job-1', true);
  const [a] = await read('topics.json');
  const b = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  const c = await kidTopics.addTopic(KID, 'fr', 'Unité 3');
  const { PracticeEpisode } = await import('../src/main/infrastructure/ibis/PracticeEpisode.ts');
  const ep = new PracticeEpisode(KID, 'fr', { onView: () => {}, onFinished: () => {} }, { topicIds: [a.id] });
  const listed = (await ep.listTasks({})) as { tasks: { id: string }[] };
  assert.equal(listed.tasks.length, 1);
  await kidTopics.mergeTopic(KID, a.id, b.id); // the practice's topic is merged away
  assert.equal(((await ep.listTasks({})) as { tasks: unknown[] }).tasks.length, 1); // still found through the pointer
  await kidTopics.moveMaterial(KID, m1, c.id); // and the material moved out of it
  await ep.showTask({ taskId: listed.tasks[0].id }); // listed before: still allowed
  ep.stop();
  await ep.persisted(); // its last write must not land in the next test's fresh folder
});

test('new material for a closed topic makes it current again; broken topic entries are left out', async () => {
  await setUp();
  const t = await kidTopics.addTopic(KID, 'fr', 'Unité 1');
  await kidTopics.updateTopic(KID, t.id, { status: 'done' });
  await waitingJob('job-1', { suggestedTopic: 'Unité 1' });
  await jobs.decide(KID, 'job-1', true);
  assert.equal((await topics.readTopics(KID)).find((x) => x.id === t.id)!.status, 'active');

  await storage.writeKidFile(KID, 'topics.json', [
    ...(await read('topics.json')),
    { id: 'tp-x', subject: 'fr' } as never,
    null as never,
  ]);
  const list = await topics.readTopics(KID);
  assert.deepEqual(
    list.map((x) => x.id),
    [t.id],
  );
});

test('a closed topic Claude picks by id opens again', async () => {
  await setUp();
  const t = await kidTopics.addTopic(KID, 'fr', 'Unité 1');
  const u = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  await kidTopics.updateTopic(KID, t.id, { status: 'done' });
  const m1 = await waitingJob('job-1', { topicId: t.id });
  await jobs.decide(KID, 'job-1', true);
  assert.equal((await topics.readTopics(KID)).find((x) => x.id === t.id)!.status, 'active');
  await kidTopics.moveMaterial(KID, m1, u.id);
});

test('a topic practice works with a broken topics.json', async () => {
  await setUp();
  await storage.writeKidFile(KID, 'topics.json', [
    null,
    { id: 'tp-a', subject: 'fr', name: 'Unité 2', status: 'active', created: '' },
  ] as never);
  const { PracticeEpisode } = await import('../src/main/infrastructure/ibis/PracticeEpisode.ts');
  const ep = new PracticeEpisode(KID, 'fr', { onView: () => {}, onFinished: () => {} }, { topicIds: ['tp-a'] });
  const learner = (await ep.learner()) as { thisSession: { onlyTopics?: string[] } };
  assert.deepEqual(learner.thisSession.onlyTopics, ['Unité 2']);
  ep.stop();
  await ep.persisted(); // its last write must not land in the next test's fresh folder
});

test('the topic of a material lives only in its job: moving it changes the job, and the list shows it', async () => {
  await setUp();
  const u = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Unité 1' });
  await jobs.decide(KID, 'job-1', true);
  await kidTopics.moveMaterial(KID, m1, u.id);
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === 'job-1')!.topicId, u.id);
  assert.equal((await entries()).find((e) => e.id === m1)!.topicId, u.id);
  const file = (await storage.readKidFile(KID, 'material.json', [])).find((e) => e.id === m1)!;
  assert.deepEqual(Object.keys(file).sort(), ['created', 'files', 'id', 'jobId', 'source', 'text']); // no copy of what the job knows
});

test('a practice never shows a task of another subject, even one it listed before switching', async () => {
  await setUp();
  await storage.writeKidFile(KID, 'tasks.json', [
    {
      id: 't-fr',
      subject: 'fr',
      topic: 'Familie',
      level: 1,
      kind: 'word',
      question: ['x'],
      solutions: ['y'],
      explain: '',
      hint: '',
    },
  ]);
  const { PracticeEpisode } = await import('../src/main/infrastructure/ibis/PracticeEpisode.ts');
  const ep = new PracticeEpisode(KID, null, { onView: () => {}, onFinished: () => {} });
  await ep.chooseSubject('fr');
  await ep.listTasks({});
  await ep.chooseSubject('ma');
  await assert.rejects(ep.showTask({ taskId: 't-fr' }), /Not found/);
  ep.stop();
  await ep.persisted(); // its last write must not land in the next test's fresh folder
});

test('two batches of new exercises for the same topic are both added on approval', async () => {
  await setUp();
  const t = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  const exercises = (id: string) =>
    storage.writeJson(inboxFile(id), {
      id,
      kind: 'exercises',
      file: '',
      subjectId: 'fr',
      subject: 'Französisch',
      topicId: t.id,
      title: 'Neue Übungen: Unité 2',
      status: 'waiting',
      created: new Date().toISOString(),
      result,
    });
  await exercises('job-1');
  await exercises('job-2');
  await jobs.decide(KID, 'job-1', true);
  await jobs.decide(KID, 'job-2', true);
  assert.equal((await read('tasks.json')).length, 2);
  assert.ok((await read('tasks.json')).every((x) => x.topicId === t.id));
});

test('merging leaves worksheets alone: their old topic id leads to the new topic', async () => {
  await setUp();
  const a = await kidTopics.addTopic(KID, 'fr', 'Unité 1');
  const b = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  const { writeWorksheet, readWorksheet } =
    await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts');
  await writeWorksheet(KID, {
    id: 'ws-1',
    code: 'A1B',
    subject: 'fr',
    title: 'Unité 1',
    topicId: a.id,
    test: false,
    tasks: [],
    created: '2026-12-01',
    status: 'returned',
  });
  await kidTopics.mergeTopic(KID, a.id, b.id);
  const sheet = (await readWorksheet(KID, 'ws-1'))!;
  assert.equal(sheet.status, 'returned'); // a check running at the same time is never overwritten
  assert.equal((await topics.findTopic(KID, sheet.topicId))!.id, b.id);
});

test('correcting the subject of approved material moves its words and tasks along', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Zahlen' });
  await jobs.decide(KID, 'job-1', true);
  await material.correctMaterial(KID, m1, { subject: 'ma' }, true);
  const math = (await read('topics.json')).find((t) => t.subject === 'ma')!;
  assert.deepEqual([(await read('tasks.json'))[0].subject, (await read('tasks.json'))[0].topicId], ['ma', math.id]);
  assert.equal((await read('words.json'))[0].subject, 'ma');
});

test('merging a current topic into a closed one, or moving material into it, makes it current again', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Brüche 2' });
  await jobs.decide(KID, 'job-1', true);
  const [current] = await read('topics.json');
  const closed = await kidTopics.addTopic(KID, 'fr', 'Brüche');
  await kidTopics.updateTopic(KID, closed.id, { status: 'done' });
  await kidTopics.mergeTopic(KID, current.id, closed.id);
  assert.equal((await topics.findTopic(KID, closed.id))!.status, 'active');

  const other = await kidTopics.addTopic(KID, 'fr', 'Alt');
  await kidTopics.updateTopic(KID, other.id, { status: 'done' });
  await kidTopics.moveMaterial(KID, m1, other.id);
  assert.equal((await topics.findTopic(KID, other.id))!.status, 'active');
});

test('a topic Ibis made for material goes away when it is left empty; one the kid made stays', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Unité 3' });
  await jobs.decide(KID, 'job-1', true);
  const kids = await kidTopics.addTopic(KID, 'fr', 'Eigenes Thema');
  await material.correctMaterial(KID, m1, { subject: 'ma' }, true); // wrong subject corrected
  const left = (await topics.readTopics(KID)).filter((t) => t.subject === 'fr').map((t) => t.name);
  assert.deepEqual(left, ['Eigenes Thema']); // the empty «Unité 3» in Französisch is gone, the kid's topic stays
  await material.withdrawMaterial(KID, m1);
  assert.ok(!(await topics.readTopics(KID)).some((t) => t.subject === 'ma')); // withdrawn: its topic in Mathe is empty too
  assert.ok(await topics.findTopic(KID, kids.id));
});

test('every way material leaves a topic Ibis made empties it: rejected, or pointed elsewhere while waiting', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Brüche' });
  await jobs.decide(KID, 'job-1', true); // «Brüche» is made for it
  const brueche = (await topics.readTopics(KID)).find((t) => t.name === 'Brüche')!;
  await waitingJob('job-2', { topicId: brueche.id }); // waits in «Brüche»
  await material.correctMaterial(KID, m1, { topicName: 'Dezimalzahlen' }, true); // A leaves: B still waits there
  assert.ok(await topics.findTopic(KID, brueche.id));
  await jobs.decide(KID, 'job-2', false); // B rejected: now it is empty
  assert.equal(await topics.findTopic(KID, brueche.id), undefined);
  // pointed elsewhere while waiting
  await waitingJob('job-3', { suggestedTopic: 'Wortschatz' });
  const m4 = await waitingJob('job-4', { suggestedTopic: 'Wortschatz' });
  await jobs.decide(KID, 'job-3', true);
  const wort = (await topics.readTopics(KID)).find((t) => t.name === 'Wortschatz')!;
  await material.correctMaterial(KID, m4, { topicId: wort.id }, false); // waits in «Wortschatz»
  await material.correctMaterial(
    KID,
    (await entries()).find((e) => e.jobId === 'job-3')!.id,
    { topicName: 'Verben' },
    true,
  );
  assert.ok(await topics.findTopic(KID, wort.id)); // still held by the waiting one
  await material.correctMaterial(KID, m4, { topicName: 'Familie' }, false);
  assert.equal(await topics.findTopic(KID, wort.id), undefined);
});

test('waiting material pointed to another topic: a goal on the topic it left follows it there', async () => {
  await setUp();
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Brüche' });
  await jobs.decide(KID, 'job-1', true); // Ibis made «Brüche»
  const a = (await topics.readTopics(KID)).find((t) => t.name === 'Brüche')!;
  const b = await kidTopics.addTopic(KID, 'fr', 'Rechnen');
  const m2 = await waitingJob('job-2', { topicId: a.id }); // waits in «Brüche»
  await material.correctMaterial(KID, m1, { topicId: b.id }, true); // the approved one leaves; the waiting one holds it
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-1',
      title: 'Test',
      subject: 'fr',
      kind: 'topic',
      topics: [],
      topicIds: [a.id],
      status: 'active',
      created: '2026-01-01',
    },
  ]);
  await material.correctMaterial(KID, m2, { topicId: b.id }, false); // now «Brüche» is empty, but the goal chose it
  assert.deepEqual((await storage.readKidFile(KID, 'goals.json', []))[0].topicIds, [b.id]); // merged: the goal follows
});

test('material moved to another subject loses a goal of the old one', async () => {
  await setUp();
  await storage.writeKidFile(KID, 'goals.json', [
    { id: 'g-fr', title: 'Test', subject: 'fr', kind: 'topic', topics: [], status: 'active', created: '2026-01-01' },
  ]);
  const m1 = await waitingJob('job-1', { goalId: 'g-fr' });
  await material.correctMaterial(KID, m1, { subject: 'ma' }, false);
  assert.equal((await entries()).find((e) => e.id === m1)?.goalId, undefined);
});

test('subject names are the same with other capitals or accents: no second subject', async () => {
  await setUp();
  const subjects = await import('./fakes/material.ts');
  await assert.rejects(subjects.addSubject(KID, { name: 'franzosisch' }), /gibt es schon/); // «Französisch» is there
});

test('an exercises job half approved by an older version is not added twice; a waiting job whose subject is not there needs a new one', async () => {
  await setUp();
  const t = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  // words of the old version: migration v5 linked them to their job
  await storage.writeKidFile(KID, 'words.json', [
    {
      id: 'w-old',
      subject: 'fr',
      question: 'die Mutter',
      answer: 'la mère',
      source: 'Neue Übungen: Französisch',
      jobId: 'job-1',
    },
  ]);
  assert.ok(t); // an exercises job from before topics: no topicId
  await storage.writeJson(inboxFile('job-1'), {
    id: 'job-1',
    kind: 'exercises',
    file: '',
    subjectId: 'fr',
    subject: 'Französisch',
    title: 'Neue Übungen: Französisch',
    status: 'waiting',
    created: new Date().toISOString(),
    result,
  });
  await jobs.decide(KID, 'job-1', true);
  assert.equal((await read('words.json')).length, 1);

  await waitingJob('job-2', { subjectId: 'xx', subject: 'Weg', suggestedTopic: 'A' });
  await assert.rejects(jobs.decide(KID, 'job-2', true), /braucht ein Fach/); // a deleted subject counts as none: a new one is needed
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === 'job-2')!.subjectId, ''); // read like that, so the inbox asks for a new subject
  await jobs.decide(KID, 'job-2', true, { name: 'NMG', color: '' });
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === 'job-2')!.status, 'approved');
  assert.ok(!(await topics.readTopics(KID)).some((x) => x.subject === 'xx'));
});

test('new exercises whose subject was deleted are still added under a new subject, even when an older item has the same title', async () => {
  await setUp();
  const t = await kidTopics.addTopic(KID, 'fr', 'Französisch');
  await storage.writeKidFile(KID, 'tasks.json', [
    {
      id: 't-old',
      subject: 'fr',
      topic: 'x',
      level: 1,
      kind: 'word',
      question: ['x'],
      solutions: ['y'],
      explain: '',
      hint: '',
      source: 'Neue Übungen: Französisch',
    },
  ]);
  await storage.writeJson(inboxFile('job-1'), {
    id: 'job-1',
    kind: 'exercises',
    file: '',
    subjectId: 'gone',
    subject: 'Weg',
    topicId: t.id,
    title: 'Neue Übungen: Französisch',
    status: 'waiting',
    created: new Date().toISOString(),
    result,
  });
  await assert.rejects(jobs.decide(KID, 'job-1', true), /braucht ein Fach/);
  await jobs.decide(KID, 'job-1', true, { name: 'NMG', color: '' });
  assert.equal((await read('tasks.json')).length, 2); // the new task came in, the older one with the same title did not block it
});

test('material of a deleted subject keeps the old subject name as suggestion, and a subject made again with it is used', async () => {
  await setUp();
  await waitingJob('job-1', {
    subjectId: 'ma-alt',
    subject: 'Mathe',
    topics: ['Stellenwerte'],
    suggestedTopic: 'Dezimalzahlen',
  });
  await assert.rejects(jobs.decide(KID, 'job-1', true), /braucht ein Fach/);
  const job = (await jobs.inbox(KID)).find((j) => j.id === 'job-1')!;
  assert.equal(job.suggestedSubject, 'Mathe'); // the inbox offers the old name, not the tag «Stellenwerte»
  const { newSubjectName } = await import('../src/shared/views/newSubject.ts');
  await jobs.decide(KID, 'job-1', true, { name: newSubjectName(job), color: '' });
  const subjects = await storage.readKidFile(KID, 'subjects.json', []);
  assert.equal(subjects.filter((s) => s.name === 'Mathe').length, 1); // «Mathe» (made again in setUp as «ma») is used, no second one
  assert.equal((await read('tasks.json'))[0].subject, 'ma');
});

test('a topic Ibis made for material stays while a learning goal or an open step is about it', async () => {
  const id = 'tp-goal-kept';
  const others = (await storage.readKidFile(KID, 'topics.json', [])).filter((t) => t.id !== id);
  const made = {
    id,
    subject: 'fr',
    name: 'Nur im Ziel',
    status: 'active' as const,
    created: '2026-12-01',
    fromMaterial: true,
  };
  await storage.writeKidFile(KID, 'topics.json', [...others, made]);
  const before = {
    goals: await storage.readKidFile(KID, 'goals.json', []),
    plan: await storage.readKidFile(KID, 'plan.json', []),
  };
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-k',
      subject: 'fr',
      kind: 'topic',
      title: 'Ziel',
      topics: [],
      topicIds: [id],
      status: 'active',
      created: '2026-12-01',
    },
  ]);
  await topics.dropIfEmpty(KID, id);
  assert.ok(
    (await storage.readKidFile(KID, 'topics.json', [])).some((t) => t.id === id),
    'kept by the goal',
  );
  await storage.writeKidFile(KID, 'goals.json', []);
  await storage.writeKidFile(KID, 'plan.json', [
    {
      id: 's-k',
      subject: 'fr',
      date: '2026-12-05',
      minutes: 10,
      kind: 'practice',
      title: 'Üben',
      focus: [],
      topicId: id,
      status: 'open',
    },
  ]);
  await topics.dropIfEmpty(KID, id);
  assert.ok(
    (await storage.readKidFile(KID, 'topics.json', [])).some((t) => t.id === id),
    'kept by the open step',
  );
  await storage.writeKidFile(KID, 'plan.json', []);
  await topics.dropIfEmpty(KID, id);
  assert.ok(!(await storage.readKidFile(KID, 'topics.json', [])).some((t) => t.id === id), 'nothing uses it: gone');
  await storage.writeKidFile(KID, 'goals.json', before.goals);
  await storage.writeKidFile(KID, 'plan.json', before.plan);
});

test('a topic Ibis made, left by its material: into the new topic when the kid chose it, kept across subjects, else gone with what merged into it', async () => {
  await setUp();
  const fresh = async () => storage.readKidFile(KID, 'topics.json', []);
  // nothing chose it: moved away, it goes (and a topic merged into it earlier goes along)
  const m1 = await waitingJob('job-91', { suggestedTopic: 'Ibis A' });
  await waitingJob('job-92', { suggestedTopic: 'Ibis B' });
  await jobs.decide(KID, 'job-91', true);
  await jobs.decide(KID, 'job-92', true);
  const a = (await fresh()).find((t) => t.name === 'Ibis A')!,
    b = (await fresh()).find((t) => t.name === 'Ibis B')!;
  const own = await kidTopics.addTopic(KID, 'fr', 'Eigenes');
  await storage.writeKidFile(KID, 'topics.json', [
    ...(await fresh()),
    { id: 'tp-alias', subject: 'fr', name: 'Alt', status: 'active', created: '', fromMaterial: true, mergedInto: a.id },
  ]);
  await kidTopics.moveMaterial(KID, m1, own.id);
  assert.ok(!(await fresh()).some((t) => t.id === a.id || t.id === 'tp-alias'), 'gone, with the topic merged into it');

  // a goal is about it: moved within the subject, it goes into the new topic and the goal follows
  const m2 = (await entries()).find((e) => e.topicId === b.id)!.id;
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-b',
      subject: 'fr',
      kind: 'topic',
      title: 'Ziel',
      topics: [],
      topicIds: [b.id],
      status: 'active',
      created: '2026-12-01',
    },
  ]);
  await kidTopics.moveMaterial(KID, m2, own.id);
  assert.equal((await fresh()).find((t) => t.id === b.id)?.mergedInto, own.id);
  assert.deepEqual((await storage.readKidFile(KID, 'goals.json', []))[0].topicIds, [own.id]);

  // a goal is about it: corrected to another subject, it stays (never merged across subjects)
  const m3 = await waitingJob('job-93', { suggestedTopic: 'Ibis C' });
  await jobs.decide(KID, 'job-93', true);
  const c = (await fresh()).find((t) => t.name === 'Ibis C')!;
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-c',
      subject: 'fr',
      kind: 'topic',
      title: 'Ziel',
      topics: [],
      topicIds: [c.id],
      status: 'active',
      created: '2026-12-01',
    },
  ]);
  await material.correctMaterial(KID, m3, { subject: 'ma' }, true);
  const left = (await fresh()).find((t) => t.id === c.id)!;
  assert.equal(left.mergedInto, undefined, 'not merged into a topic of another subject');
  assert.deepEqual((await storage.readKidFile(KID, 'goals.json', []))[0].topicIds, [c.id]);
});

test('a level the kid gave a topic counts for the topic it went into, also when the goal still holds the old id', async () => {
  await setUp();
  const a = await kidTopics.addTopic(KID, 'fr', 'Unité 1');
  const b = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  // as after a merge that stopped halfway: the goal still holds a.id
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-l',
      subject: 'fr',
      kind: 'topic',
      title: 'Ziel',
      topics: [],
      topicIds: [a.id],
      topicLevels: { [a.id]: 'new' },
      status: 'active',
      created: '2026-12-01',
    },
  ]);
  await storage.writeKidFile(
    KID,
    'topics.json',
    (await storage.readKidFile(KID, 'topics.json', [])).map((t) => (t.id === a.id ? { ...t, mergedInto: b.id } : t)),
  );
  const goals = await import('./helpers/goals.ts');
  const overview = (await goals.goalsOverview(KID)) as { goals: { topicLevels: object }[] };
  assert.deepEqual(overview.goals[0].topicLevels, { [b.id]: 'new' }, 'Ibis sees the level under the live topic');
  // the form shows b.id: the kid's answer for it is kept, and stored under the live id
  assert.deepEqual(await goals.setTopicLevels(KID, 'g-l', { [b.id]: 'unsure' }, 'kid'), { [b.id]: 'unsure' });
  // a form shown before the merge answers with the old id: it counts for the topic it went into
  assert.deepEqual(await goals.setTopicLevels(KID, 'g-l', { [a.id]: 'known' }, 'kid'), { [b.id]: 'known' });
});

test("an Ibis topic a kid's topic went into before this version stays, so the kid's topic keeps leading somewhere", async () => {
  await setUp();
  const m = await waitingJob('job-96', { suggestedTopic: 'Von Ibis alt' });
  await jobs.decide(KID, 'job-96', true);
  const ibisTopic = (await read('topics.json')).find((t) => t.name === 'Von Ibis alt')!;
  // as an older version merged it: the kid's topic points to it, and it kept fromMaterial
  await storage.writeKidFile(KID, 'topics.json', [
    ...(await read('topics.json')),
    { id: 'tp-kid', subject: 'fr', name: 'Meins alt', status: 'active', created: '', mergedInto: ibisTopic.id },
  ]);
  await material.withdrawMaterial(KID, m);
  assert.ok((await read('topics.json')).some((t) => t.id === ibisTopic.id));
});

test("a topic Ibis made becomes the kid's when the kid merges another topic into it: it never goes away by itself", async () => {
  await setUp();
  const m = await waitingJob('job-95', { suggestedTopic: 'Von Ibis' });
  await jobs.decide(KID, 'job-95', true);
  const ibisTopic = (await read('topics.json')).find((t) => t.name === 'Von Ibis')!;
  const own = await kidTopics.addTopic(KID, 'fr', 'Meins');
  await kidTopics.mergeTopic(KID, own.id, ibisTopic.id);
  await material.withdrawMaterial(KID, m); // its last material goes
  const left = await read('topics.json');
  assert.ok(
    left.some((t) => t.id === ibisTopic.id),
    'the kid decided about it: it stays',
  );
  assert.ok(
    left.some((t) => t.id === own.id),
    "the kid's own topic stays",
  );
});

test('merging moves learning goals and plan steps to the topic it went into; later goal changes keep it', async () => {
  await setUp();
  const a = await kidTopics.addTopic(KID, 'fr', 'Unité 1');
  const b = await kidTopics.addTopic(KID, 'fr', 'Unité 2');
  await storage.writeKidFile(KID, 'goals.json', [
    {
      id: 'g-m',
      subject: 'fr',
      kind: 'topic',
      title: 'Ziel',
      topics: [],
      topicIds: [a.id, b.id],
      status: 'active',
      created: '2026-12-01',
    },
  ]);
  await storage.writeKidFile(KID, 'plan.json', [
    {
      id: 's-open',
      goalId: 'g-m',
      subject: 'fr',
      date: '2099-01-05',
      minutes: 10,
      kind: 'practice',
      title: 'Üben',
      focus: [],
      topicId: a.id,
      status: 'open',
    },
    {
      id: 's-done',
      goalId: 'g-m',
      subject: 'fr',
      date: '2026-11-05',
      minutes: 10,
      kind: 'practice',
      title: 'Üben',
      focus: [],
      topicId: a.id,
      status: 'done',
    },
  ]);
  await kidTopics.mergeTopic(KID, a.id, b.id);
  assert.deepEqual(
    (await storage.readKidFile(KID, 'goals.json', []))[0].topicIds,
    [b.id],
    'the goal holds the topic once',
  );
  assert.deepEqual(
    (await storage.readKidFile(KID, 'plan.json', [])).map((s) => s.topicId),
    [b.id, b.id],
  );
  const { updateGoal } = await import('./helpers/goals.ts');
  await updateGoal(KID, 'g-m', { title: 'Neuer Titel' }, 'ibis');
  assert.equal(
    (await storage.readKidFile(KID, 'plan.json', [])).find((s) => s.id === 's-open')?.topicId,
    b.id,
    'a change without topics keeps the step on its topic',
  );
});

test("material for a goal never changes the goal by itself: Ibis hears when its topic is not one of the goal's", async () => {
  await setUp();
  const own = await kidTopics.addTopic(KID, 'fr', 'Unité 1');
  const goalsBefore = [
    {
      id: 'g-t',
      subject: 'fr',
      kind: 'topic' as const,
      title: 'Mit Themen',
      topics: [],
      topicIds: [own.id],
      status: 'active' as const,
      created: '2026-12-01',
    },
    {
      id: 'g-all',
      subject: 'fr',
      kind: 'topic' as const,
      title: 'Ganzes Fach',
      topics: [],
      status: 'active' as const,
      created: '2026-12-01',
    },
  ];
  await storage.writeKidFile(KID, 'goals.json', goalsBefore);
  const events = path.join(storage.kidFolder(KID), 'events.jsonl');
  await fs.rm(events, { force: true });
  await waitingJob('job-71', { suggestedTopic: 'Unité 2', goalId: 'g-t' });
  await waitingJob('job-72', { suggestedTopic: 'Unité 3', goalId: 'g-all' });
  await waitingJob('job-73', { topicId: own.id, goalId: 'g-t' });
  for (const id of ['job-71', 'job-72', 'job-73']) await jobs.decide(KID, id, true);
  assert.deepEqual(
    await storage.readKidFile(KID, 'goals.json', []),
    goalsBefore,
    'the kid decides what a goal is about',
  );
  const said = (await fs.readFile(events, 'utf8'))
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l).text as string);
  const hints = said.filter((t) => /not one of the goal's topics/.test(t));
  assert.equal(hints.length, 1, 'only the material outside a goal with topics');
  assert.match(hints[0], /goal g-t.*"Unité 2".*update_goal topicIds/);
  // long names are cut, never the instruction (an event holds 300 characters)
  await fs.rm(events, { force: true });
  await waitingJob('job-74', { title: 'x'.repeat(120), suggestedTopic: 'y'.repeat(60), goalId: 'g-t' });
  await jobs.decide(KID, 'job-74', true);
  const long = (await fs.readFile(events, 'utf8'))
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l).text as string)
    .find((t) => /not one of the goal's topics/.test(t))!;
  assert.match(long, /update_goal topicIds/);
  assert.ok(long.endsWith("not one of the goal's topics."), long);
});

test('a practice is repeated in the same scope, also when only one topic is known', async () => {
  const { repeatStart } = await import('../src/shared/views/topics.ts');
  assert.deepEqual(repeatStart({ subjectId: 'fr', topicId: 'tp-a' }), { topicId: 'tp-a' }); // a view of a topic practice
  assert.deepEqual(repeatStart({ subjectId: 'fr', topicIds: ['tp-a'] }), { topicId: 'tp-a' }); // a saved practice
  assert.deepEqual(repeatStart({ subjectId: 'fr', goalId: 'g-1', topicIds: ['tp-a', 'tp-b'] }), { goalId: 'g-1' });
  assert.deepEqual(repeatStart({ subjectId: 'fr', topicId: 'tp-a', again: { goalId: 'g-1' } }), { goalId: 'g-1' }); // the start as asked wins
  const { practicePage } = await import('../src/shared/views/topics.ts');
  assert.equal(practicePage({ goalId: 'g-1', topicId: 'tp-a' }, 'fr'), 'practice/fr/tp-a'); // one topic for a goal: never the wider goal
});
