// consistency.test.ts – The rules that must always hold for a kid's files, checked after mixed runs of
// everything that changes content (approve, move, merge, correct, withdraw, new exercises), plus the
// rules that keep them: only the engine room writes, files are checked when read.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import type { Job, MaterialResult } from '../src/shared/views/material.ts';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-consistency-'));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const jobs = await import('./fakes/jobs.ts');
const material = await import('./fakes/material.ts');
const kidTopics = await import('./fakes/kidTopics.ts');
const subjects = await import('./fakes/material.ts');
const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
const { StartPracticeCommand } = await import('../src/main/application/practice/commands/StartPractice.ts');
const { SubmitAnswerCommand } = await import('../src/main/application/practice/commands/SubmitAnswer.ts');
const { NextTaskCommand } = await import('../src/main/application/practice/commands/NextTask.ts');
const { FinishPracticeCommand } = await import('../src/main/application/practice/commands/FinishPractice.ts');
const { canonicalTopic } = await import('../src/shared/views/topics.ts');

const KID = 'kim-consistency';
// A fake "claude": each page of a chapter gets another topic name, like Claude often does.
const bin = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-fake-claude-'));
const page = (topic: string) =>
  JSON.stringify({
    result: JSON.stringify({
      title: topic,
      subject: 'fr',
      suggestedTopic: topic,
      topics: [],
      summary: '',
      kind: 'textbook',
      words: [{ question: 'die Mutter', answer: 'la mère' }],
      stumblingBlocks: [],
      goals: [],
      tasks: [],
    }),
  });
await fs.writeFile(
  path.join(bin, 'claude'),
  `#!/bin/sh\ncase "$*" in *seite1*seite2*) echo '${page('Beide Seiten')}';; *seite2*) echo '${page('Drôle de famille')}';; *) echo '${page('Unité 2')}';; esac\n`,
  { mode: 0o755 },
);
process.env.PATH = bin + path.delimiter + process.env.PATH;
const until = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 200 && !(await check()); i++) await new Promise((r) => setTimeout(r, 20));
};
const result: MaterialResult = {
  summary: '',
  kind: 'textbook',
  words: [{ question: 'die Mutter', answer: 'la mère' }],
  stumblingBlocks: ['Akzente'],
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
  const entry = await storage.locked(storage.practiceLock(KID), () =>
    material.addEntryNow(KID, { source: 'text', text: id }, id),
  );
  await storage.writeJson(inboxFile(id), {
    id,
    kind: 'material',
    materialId: entry.id,
    file: '',
    text: id,
    subjectId: 'fr',
    subject: 'Französisch',
    topics: ['Familie'],
    title: 'Gleicher Titel',
    status: 'waiting',
    created: new Date().toISOString(),
    result,
    ...over,
  });
  return entry.id;
}

// What must always be true. Returns the broken rules (empty: all fine).
async function broken(): Promise<string[]> {
  const [subjectList, topicList, words, tasks, entries, inbox] = await Promise.all([
    storage.readKidFile(KID, 'subjects.json', []),
    storage.readKidFile(KID, 'topics.json', []),
    storage.readKidFile(KID, 'words.json', []),
    storage.readKidFile(KID, 'tasks.json', []),
    storage.readKidFile(KID, 'material.json', []),
    jobs.inbox(KID),
  ]);
  const out: string[] = [];
  const subjectThere = (id: string) => subjectList.some((s) => s.id === id);
  for (const t of topicList) if (!subjectThere(t.subject)) out.push(`topic ${t.id} has no subject`);
  for (const x of [...words, ...tasks]) {
    const topic = canonicalTopic(topicList, x.topicId);
    if (!subjectThere(x.subject)) out.push(`${x.id} has no subject`);
    if (!topic) out.push(`${x.id} has no live topic`);
    else if (topic.subject !== x.subject) out.push(`${x.id} is in a topic of another subject`);
    if (!inbox.some((j) => j.id === x.jobId)) out.push(`${x.id} does not know its job`);
  }
  for (const j of inbox.filter((j) => j.kind === 'material')) {
    if (entries.filter((e) => e.jobId === j.id).length !== 1)
      out.push(`material job ${j.id} has not exactly one entry`);
    if (j.status === 'approved') {
      const topic = canonicalTopic(topicList, j.topicId);
      if (!topic || topic.subject !== j.subjectId) out.push(`approved job ${j.id} has no live topic of its subject`);
    }
  }
  for (const e of entries) if (!inbox.some((j) => j.id === e.jobId)) out.push(`entry ${e.id} has no job`);
  return out;
}

test('the rules hold after a mixed run of approving, moving, merging, correcting, withdrawing and new exercises', async () => {
  await setUp();
  const step = async (what: string, run: () => Promise<unknown>) => {
    await run();
    assert.deepEqual(await broken(), [], 'after: ' + what);
  };
  const m1 = await waitingJob('job-1', { suggestedTopic: 'Unité 1' });
  const m2 = await waitingJob('job-2', { suggestedTopic: 'Unité 2' }); // the same title as job-1: nothing may mix them up
  const m3 = await waitingJob('job-3', { subjectId: '', subject: '', suggestedSubject: 'Geschichte' });
  await step('approve 1', () => jobs.decide(KID, 'job-1', true));
  await step('approve 2', () => jobs.decide(KID, 'job-2', true));
  await step('approve 3 with a new subject', () => jobs.decide(KID, 'job-3', true, { name: 'Geschichte', color: '' }));
  const [u1, u2] = (await storage.readKidFile(KID, 'topics.json', [])).filter((t) => t.subject === 'fr');
  await step('move 1 into Unité 2', () => kidTopics.moveMaterial(KID, m1, u2.id));
  assert.equal(
    (await storage.readKidFile(KID, 'topics.json', [])).some((t) => t.id === u1.id),
    false,
    'the empty topic Ibis made, chosen by nothing, went away',
  );
  const back = await kidTopics.addTopic(KID, 'fr', 'Unité 1'); // a new topic of the same name: the merged one is not live
  await step('move 1 back into a new topic', () => kidTopics.moveMaterial(KID, m1, back.id));
  await step('merge Unité 1 into Unité 2', () => kidTopics.mergeTopic(KID, back.id, u2.id));
  await step('correct 3 to Mathe: «Geschichte» was made for it and goes away with its topics', () =>
    material.correctMaterial(KID, m3, { subject: 'ma' }, true),
  );
  assert.ok(!(await storage.readKidFile(KID, 'subjects.json', [])).some((s) => s.name === 'Geschichte'));
  await step('correct 2 to Mathe and back', async () => {
    await material.correctMaterial(KID, m2, { subject: 'ma' }, true);
    await material.correctMaterial(KID, m2, { subject: 'fr' }, true);
  });
  await step('withdraw 1', () => material.withdrawMaterial(KID, m1));
  const t = (await storage.readKidFile(KID, 'topics.json', [])).find((x) => x.subject === 'fr' && !x.mergedInto)!;
  await step('new exercises for a topic, approved', async () => {
    // as makeExercises writes it, after Claude answered
    await storage.writeJson(inboxFile('job-4'), {
      id: 'job-4',
      kind: 'exercises',
      file: '',
      subjectId: 'fr',
      subject: 'Französisch',
      topicId: t.id,
      title: 'Gleicher Titel',
      status: 'waiting',
      created: new Date().toISOString(),
      result,
    });
    await jobs.decide(KID, 'job-4', true);
  });
  // each item came from exactly the job that made it, even with equal titles
  const words = await storage.readKidFile(KID, 'words.json', []);
  assert.equal(words.filter((w) => w.jobId === 'job-2').length, 1);
  assert.equal(words.filter((w) => w.jobId === 'job-1').length, 0, 'withdrawn');
});

test('every file is checked when it is read: broken entries are left out, a broken file gives the fallback', async () => {
  await setUp();
  const folder = storage.kidFolder(KID);
  await fs.writeFile(
    path.join(folder, 'topics.json'),
    JSON.stringify([{ id: 'tp-1', subject: 'fr', name: 'Unité 2' }, null, { id: 3 }, 'x']),
  );
  await fs.writeFile(path.join(folder, 'material.json'), JSON.stringify({ not: 'a list' }));
  await fs.writeFile(path.join(folder, 'words.json'), '{ broken');
  await fs.writeFile(path.join(folder, 'flashcards.json'), JSON.stringify([1, 2]));
  assert.deepEqual(await storage.readKidFile(KID, 'topics.json', []), [
    { id: 'tp-1', subject: 'fr', name: 'Unité 2', status: 'active', created: '' },
  ]);
  assert.deepEqual(await storage.readKidFile(KID, 'material.json', []), []);
  assert.deepEqual(await storage.readKidFile(KID, 'words.json', []), []);
  assert.deepEqual(await storage.readKidFile(KID, 'flashcards.json', {}), {});
  assert.deepEqual(await material.materialList(KID), []);
});

test('subjects are made only by the engine room: an id from the name, no name twice', async () => {
  await setUp();
  const s = await subjects.addSubject(KID, { name: 'Musik', book: '', color: '#123456' });
  assert.deepEqual([s.id, s.name, s.color, s.level, !!s.fromMaterial], ['musik', 'Musik', '#123456', 1, false]);
  await assert.rejects(subjects.addSubject(KID, { name: 'musik', book: '', color: '' }), /gibt es schon/);
  await assert.rejects(subjects.addSubject(KID, { name: '  ', book: '', color: '' }), /Namen/);
});

test('a practice by itself saves flashcards in the engine room, without losing what changed meanwhile', async () => {
  await setUp();
  await storage.writeKidFile(KID, 'words.json', [
    { id: 'w-1', subject: 'fr', question: 'die Mutter', answer: 'la mère' },
    { id: 'w-2', subject: 'fr', question: 'der Vater', answer: 'le père' },
  ]);
  await storage.writeKidFile(KID, 'flashcards.json', { 'w-other': { box: 3, last: '2026-11-01' } }); // e.g. from a practice with Ibis
  const kid = mediatorFor('kid');
  let view = await kid.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'flashcards' });
  for (let i = 0; i < 2 && view?.task; i++) {
    const big = view.task.question.find((q) => typeof q === 'object' && 'big' in q) as { big: string };
    const right = big.big === 'die Mutter';
    for (let t = 0; t < 2; t++) {
      view = (await kid.send(SubmitAnswerCommand, { kidId: KID, text: right ? 'la mère' : 'falsch' })).view ?? null;
      if (view!.task!.state !== 'retry') break;
    }
    if (view!.hasNext) view = await kid.send(NextTaskCommand, { kidId: KID });
  }
  const end = await kid.send(FinishPracticeCommand, { kidId: KID });
  assert.deepEqual([end?.right, end?.total], [1, 2]);
  const cards = await storage.readKidFile(KID, 'flashcards.json', {});
  assert.deepEqual(Object.keys(cards).sort(), ['w-1', 'w-2', 'w-other']);
  assert.equal(cards['w-other'].box, 3);
  assert.ok(cards['w-1'].box > cards['w-2'].box);
});

test('files uploaded together are one material: one entry, one job, read in one go, approved once', async () => {
  await setUp();
  const folder = path.join(storage.kidFolder(KID), 'material');
  await fs.mkdir(folder, { recursive: true });
  for (const f of ['1-1-seite1.jpg', '1-2-seite2.jpg', '2-1-seite2.jpg']) await fs.writeFile(path.join(folder, f), 'x');
  await Promise.all([
    jobs.readMaterial(KID, ['1-1-seite1.jpg', '1-2-seite2.jpg'], () => {}),
    jobs.readMaterial(KID, ['2-1-seite2.jpg'], () => {}),
  ]);
  await until(async () => (await jobs.inbox(KID)).every((j) => j.status !== 'running'));
  const entries = await material.materialList(KID);
  assert.deepEqual(
    entries.map((e) => e.files).sort((a, b) => b.length - a.length),
    [['1-1-seite1.jpg', '1-2-seite2.jpg'], ['2-1-seite2.jpg']],
  );
  const together = entries.find((e) => e.files.length === 2)!;
  const job = (await jobs.inbox(KID)).find((j) => j.id === together.jobId)!;
  assert.equal(job.suggestedTopic, 'Beide Seiten', 'Claude got both files in one question');
  assert.equal(
    (await jobs.inbox(KID)).find((j) => j.id !== job.id)!.suggestedTopic,
    'Drôle de famille',
    'uploaded apart: its own material',
  );
  await jobs.decide(KID, job.id, true);
  assert.equal((await material.materialList(KID)).find((e) => e.id === together.id)!.status, 'approved');
  assert.deepEqual(
    (await storage.readKidFile(KID, 'words.json', [])).map((w) => w.materialId),
    [together.id],
  );
  assert.deepEqual(await broken(), []);
});

test('material uploaded from a subject or topic page keeps that subject and topic', async () => {
  await setUp();
  const folder = path.join(storage.kidFolder(KID), 'material');
  await fs.mkdir(folder, { recursive: true });
  for (const f of ['1-1-a.jpg', '2-1-b.jpg']) await fs.writeFile(path.join(folder, f), 'x');
  const brueche = await kidTopics.addTopic(KID, 'ma', 'Brüche');
  // Claude says Französisch / Unité 2 for every page: the choice of the page wins
  const fromTopic = await jobs.readMaterial(KID, ['1-1-a.jpg'], () => {}, { subjectId: 'ma', topicId: brueche.id });
  const fromSubject = await jobs.readMaterial(KID, ['2-1-b.jpg'], () => {}, { subjectId: 'ma' });
  assert.deepEqual(
    [fromTopic.subjectId, fromTopic.topicId, fromTopic.chosen],
    ['ma', brueche.id, 'topic'],
    'set before Claude reads it',
  );
  await until(async () => (await jobs.inbox(KID)).every((j) => j.status !== 'running'));
  const read = async (id: string) => (await jobs.inbox(KID)).find((j) => j.id === id)!;
  assert.deepEqual([(await read(fromTopic.id)).subjectId, (await read(fromTopic.id)).topicId], ['ma', brueche.id]);
  assert.deepEqual(
    [
      (await read(fromSubject.id)).subjectId,
      (await read(fromSubject.id)).topicId,
      (await read(fromSubject.id)).suggestedTopic,
    ],
    ['ma', undefined, 'Unité 2'],
    "the topic is Claude's, in the chosen subject",
  );
  await jobs.decide(KID, fromSubject.id, true);
  const approvedTopic = (await read(fromSubject.id)).topicId;
  assert.equal((await storage.readKidFile(KID, 'topics.json', [])).find((t) => t.id === approvedTopic)!.subject, 'ma');
  // a subject or topic that is gone (or of another subject) is an error, and nothing is left behind
  const before = (await material.materialList(KID)).length;
  await assert.rejects(
    jobs.readMaterial(KID, ['1-1-a.jpg'], () => {}, { subjectId: 'weg' }),
    /Fach gibt es nicht/,
  );
  await assert.rejects(
    jobs.addMaterialText(KID, 'Brüche kürzen und erweitern', () => {}, { subjectId: 'fr', topicId: brueche.id }),
    /Thema gibt es nicht/,
  );
  assert.equal((await material.materialList(KID)).length, before);
  assert.deepEqual(await broken(), []);
});

test('subject and topic can be chosen from the list or typed as a new name', async () => {
  await setUp();
  const m = await waitingJob('job-1', { suggestedTopic: 'Unité 2' });
  const u = await kidTopics.addTopic(KID, 'fr', 'Unité 1');
  await material.correctMaterial(KID, m, { topicId: u.id }, false);
  assert.equal((await jobs.inbox(KID))[0].topicId, u.id);
  await material.correctMaterial(KID, m, { subjectName: 'Geschichte' }, false); // waiting: made on approval
  let job = (await jobs.inbox(KID))[0];
  assert.deepEqual(
    [job.subjectId, job.suggestedSubject, job.suggestedTopic, job.topicId],
    ['', 'Geschichte', 'Unité 1', undefined],
  );
  await material.correctMaterial(KID, m, { topicName: 'Römer' }, false);
  await jobs.decide(KID, 'job-1', true, { name: 'Geschichte', color: '' });
  job = (await jobs.inbox(KID))[0];
  const topic = (await storage.readKidFile(KID, 'topics.json', [])).find((t) => t.id === job.topicId)!;
  assert.deepEqual([job.subject, topic.name], ['Geschichte', 'Römer']);
  // approved: typing an existing name moves it there, with its words and tasks
  await material.correctMaterial(KID, m, { subjectName: 'mathe' }, true);
  assert.equal((await storage.readKidFile(KID, 'words.json', []))[0].subject, 'ma');
  await material.correctMaterial(KID, m, { topicName: 'Brüche' }, true);
  const words = await storage.readKidFile(KID, 'words.json', []);
  assert.equal(
    (await storage.readKidFile(KID, 'topics.json', [])).find((t) => t.id === words[0].topicId)!.name,
    'Brüche',
  );
  assert.deepEqual(await broken(), []);
});

test('temporary files of unfinished writes are removed at start, nothing else', async () => {
  await setUp();
  const folder = storage.kidFolder(KID);
  await fs.mkdir(path.join(folder, 'inbox'), { recursive: true });
  await fs.writeFile(path.join(folder, 'words.json.123-4.tmp'), '{ half');
  await fs.writeFile(path.join(folder, 'inbox', 'job-1.json.123-5.tmp'), '{ half');
  assert.equal(await storage.removeLeftoverTemp(KID), 2);
  assert.deepEqual(
    (await fs.readdir(folder)).filter((n) => n.endsWith('.tmp')),
    [],
  );
  assert.ok((await fs.readdir(folder)).includes('profile.json'));
});
