import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import type { Job, MaterialResult } from '../src/shared/views/material.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-material-');
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const jobs = await import('./fakes/jobs.ts');
const material = await import('./fakes/material.ts');
const addEntry = (kid: string, source: { source: 'file' | 'text'; files?: string[]; text?: string }, jobId: string) =>
  storage.locked(storage.practiceLock(kid), () => material.addEntryNow(kid, source, jobId));

const KID = 'kim-material';
const result: MaterialResult = {
  summary: 'Stellenwerte',
  kind: 'textbook',
  words: [{ question: 'Zehntel', answer: 'z' }],
  stumblingBlocks: [],
  goals: [],
  tasks: [
    {
      topic: 'Stellenwerte',
      level: 1,
      kind: 'number',
      question: ['Wie viele Zehntel hat ', { big: '0.4' }, '?'],
      solutions: ['4'],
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
    about: '',
    maxMinutes: 40,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-01-01',
  });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', material: 0 },
    { id: 'fr', name: 'Französisch', color: '#1f4fd1', book: '', material: 0 },
  ]);
}

async function waitingJob(id: string, over: Partial<Job> = {}): Promise<string> {
  const entry = await addEntry(KID, { source: 'text', text: 'Dezimalzahlen, Stellenwerte' }, id);
  await storage.writeJson(inboxFile(id), {
    id,
    kind: 'material',
    materialId: entry.id,
    file: '',
    text: 'Dezimalzahlen',
    subjectId: 'fr',
    subject: 'Französisch',
    topics: ['Stellenwerte'],
    title: 'Stellenwerte',
    status: 'waiting',
    created: new Date().toISOString(),
    result,
    ...over,
  });
  return entry.id;
}

test('text material is checked before it goes to Claude', async () => {
  await setUp();
  await assert.rejects(
    jobs.addMaterialText(KID, 'kurz', () => {}),
    /10/,
  );
});

test('a wrong subject is corrected before approval, and approval uses the corrected subject', async () => {
  await setUp();
  const id = await waitingJob('job-2');
  await material.correctMaterial(KID, id, { subject: 'ma', topics: ['Dezimalzahlen'] }, false);
  await jobs.decide(KID, 'job-2', true);
  const tasks = await storage.readKidFile(KID, 'tasks.json', []);
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].subject, 'ma');
  assert.equal(tasks[0].materialId, id);
  const [word] = await storage.readKidFile(KID, 'words.json', []);
  assert.deepEqual([word.subject, word.topic, word.materialId], ['ma', 'Dezimalzahlen', id]);
  const [entry] = await material.materialList(KID);
  assert.deepEqual([entry.status, entry.tasks, entry.words], ['approved', 1, 1]);
  await assert.rejects(material.correctMaterial(KID, id, { subject: 'fr' }, false), /Nur die Eltern/);
  await material.correctMaterial(KID, id, { subject: 'fr' }, true);
  assert.equal((await storage.readKidFile(KID, 'tasks.json', []))[0].subject, 'fr');
});

test('what the kid corrects is kept when Ibis reads the material again', async () => {
  await setUp();
  const id = await waitingJob('job-7', { status: 'failed' });
  await material.correctMaterial(KID, id, { subject: 'ma' }, false);
  assert.equal((await jobs.inbox(KID))[0].chosen, 'subject');
  await material.correctMaterial(KID, id, { topicName: 'Brüche' }, false);
  assert.equal((await jobs.inbox(KID))[0].chosen, 'topic');
  await material.correctMaterial(KID, id, { subject: 'fr' }, false);
  const job = (await jobs.inbox(KID))[0];
  assert.deepEqual([job.chosen, job.subjectId, job.suggestedTopic], ['subject', 'fr', 'Brüche']);
});

test('an entry from before migration v7 reads with its file as a list', async () => {
  await setUp();
  await storage.writeJson(path.join(storage.kidFolder(KID), 'material.json'), [
    { id: 'm-1', source: 'file', file: '1-a.jpg', jobId: 'job-1', created: '2026-10-01' },
    { id: 'm-2', source: 'text', text: 'Brüche', jobId: 'job-2', created: '2026-10-02' },
  ]);
  assert.deepEqual(
    (await storage.readKidFile(KID, 'material.json', [])).map((e) => e.files),
    [['1-a.jpg'], []],
  );
});

test('material without a fitting subject needs a new subject from the parents', async () => {
  await setUp();
  await waitingJob('job-3', { subjectId: '', subject: '', suggestedSubject: 'NMG' });
  await assert.rejects(jobs.decide(KID, 'job-3', true), /braucht ein Fach/);
  await jobs.decide(KID, 'job-3', true, { name: 'NMG', color: '#8a4fd1' });
  const subjects = await storage.readKidFile(KID, 'subjects.json', []);
  const nmg = subjects.find((s) => s.name === 'NMG')!;
  assert.ok(nmg);
  assert.equal((await storage.readKidFile(KID, 'tasks.json', []))[0].subject, nmg.id);
});

test('withdrawing material removes exactly its tasks and words', async () => {
  await setUp();
  const id = await waitingJob('job-4');
  await jobs.decide(KID, 'job-4', true);
  const other = {
    id: 't-other',
    subject: 'fr',
    topic: 'x',
    level: 1,
    kind: 'word' as const,
    question: ['x'],
    solutions: ['y'],
    explain: '',
    hint: '',
  };
  await storage.writeKidFile(KID, 'tasks.json', [...(await storage.readKidFile(KID, 'tasks.json', [])), other]);
  await material.withdrawMaterial(KID, id);
  assert.deepEqual(
    (await storage.readKidFile(KID, 'tasks.json', [])).map((t) => t.id),
    ['t-other'],
  );
  assert.equal((await storage.readKidFile(KID, 'words.json', [])).length, 0);
  assert.equal((await material.materialList(KID))[0].status, 'rejected');

  const lost = await waitingJob('job-6');
  await jobs.decide(KID, 'job-6', true);
  await fs.rm(path.join(storage.kidFolder(KID), 'inbox', 'job-6.json'));
  assert.equal((await material.materialList(KID)).find((e) => e.id === lost)!.status, 'failed');
  await material.withdrawMaterial(KID, lost);
  assert.deepEqual(
    (await storage.readKidFile(KID, 'tasks.json', [])).map((t) => t.id),
    ['t-other'],
  );
  assert.equal(
    (await material.materialList(KID)).some((e) => e.id === lost),
    false,
  );
});

test('a command that fails after it changed content leaves content, material, jobs and topics on disk as they were', async () => {
  await setUp();
  const id = await waitingJob('job-7');
  await jobs.decide(KID, 'job-7', true);
  const job = (await jobs.inbox(KID)).find((j) => j.id === 'job-7')!;
  const topics = await storage.readKidFile(KID, 'topics.json', []);
  await storage.writeKidFile(KID, 'topics.json', [
    ...topics,
    { id: 'tp-other', subject: job.subjectId, name: 'Anderes', status: 'active', created: '2026-01-01' },
  ]);
  const files = ['words.json', 'tasks.json', 'material.json', 'topics.json', 'inbox/job-7.json'];
  const onDisk = () =>
    Promise.all(files.map((f) => fs.readFile(path.join(storage.kidFolder(KID), f), 'utf8').catch(() => null)));
  const before = await onDisk();
  assert.ok((await storage.readKidFile(KID, 'tasks.json', [])).some((t) => t.materialId === id));

  await assert.rejects(material.withdrawMaterial(KID, id, new material.GoalsThatFail()), /goals cannot be read/);
  assert.deepEqual(await onDisk(), before);

  await assert.rejects(
    material.moveMaterial(KID, id, 'tp-other', new material.GoalsThatFail()),
    /goals cannot be read/,
  );
  assert.deepEqual(await onDisk(), before);

  await material.moveMaterial(KID, id, 'tp-other');
  assert.ok((await storage.readKidFile(KID, 'tasks.json', [])).every((t) => t.topicId === 'tp-other'));
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === 'job-7')!.topicId, 'tp-other');
});

test("the parents' overview groups material by subject and topic and shows how well it goes", async () => {
  await setUp();
  const id = await waitingJob('job-5', { suggestedTopic: 'Stellenwerte' });
  await jobs.decide(KID, 'job-5', true);
  const [t] = await storage.readKidFile(KID, 'tasks.json', []);
  await material.saveSession(KID, {
    subject: 'fr',
    mode: 'tutor',
    date: new Date().toISOString(),
    total: 2,
    correct: 1,
    stars: 15,
    tasks: [
      { topic: 'Stellenwerte', level: 1, correct: true, attempts: 1, taskId: t.id },
      { topic: 'Stellenwerte', level: 1, correct: false, attempts: 2, taskId: t.id },
    ],
  });
  const tree = (await material.materialOverview(KID)) as {
    subject: string;
    topics: { topic: string; entries: { id: string; solveRate: number | null }[] }[];
  }[];
  const fr = tree.find((s) => s.subject === 'Französisch')!;
  assert.equal(fr.topics[0].topic, 'Stellenwerte');
  assert.equal(fr.topics[0].entries[0].id, id);
  assert.equal(fr.topics[0].entries[0].solveRate, 0.5);
});

test('Claude gets more time for each more page of one material', () => {
  assert.equal(jobs.materialTime(1), 300_000);
  assert.equal(jobs.materialTime(4), 300_000 + 3 * jobs.PAGE_TIME_MS);
});

test('the labels of a filled-in maths sheet reach the topic of the material with the approval, not the subject', async () => {
  await setUp();
  const { cleanResult } = await import('../src/main/domain/material/cleanResult.ts');
  const { GetTopicStatsQuery } = await import('../src/main/application/topics/queries/GetTopicStats.ts');
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const mistake = { question: '42 − 17', given: '35', label: 'regrouping', step: '40 − 10 statt 30 − 10' };
  const check = { way: 'reverse', result: '4' };
  const sheet = cleanResult(
    { ...result, kind: 'worksheet', mistakes: [mistake], tasks: [{ ...result.tasks[0], check }] },
    1,
    [],
    { id: 'ma', name: 'Mathe' },
  );
  await waitingJob('job-9', { subjectId: 'ma', subject: 'Mathe', result: sheet });
  await jobs.decide(KID, 'job-9', true);
  const [maths] = await storage.readKidFile(KID, 'subjects.json', []);
  assert.equal('stumblingBlocks' in maths, false);
  const stats = await mediatorFor('kid').send(GetTopicStatsQuery, { kidId: KID });
  assert.deepEqual(
    Object.values(stats).map((s) => s.blocks.map((b) => [b.label, b.source])),
    [[['Übertrag', 'sheet']]],
  );
});

// Why Greek: no line of the app names it, so this shows that a new language needs no change in the code.
const GREEK_PAGE = {
  summary: 'Im Dorf',
  kind: 'textbook',
  words: [
    { question: 'der Wald', answer: 'το δάσος', questionLang: 'de-CH', answerLang: 'el-GR' },
    { question: 'der See', answer: 'η λίμνη', questionLang: 'de-CH', answerLang: 'el-GR' },
  ],
  languages: [{ tag: 'el-GR', letters: ['ά', 'έ', 'ή'], form: ['accent'], articles: [['ο', 'η', 'το']] }],
  listening: [
    {
      title: 'Στο χωριό',
      lang: 'el-GR',
      lines: [{ speaker: 'Νίκος', text: 'Το δάσος είναι μεγάλο.' }],
      questions: [
        { kind: 'choice', question: ['Wie ist der Wald?'], choices: ['gross', 'klein'], solutions: ['gross'] },
      ],
    },
  ],
};

test('a language the app has never seen goes from the import to a dictation without a change in the code', async () => {
  const { cleanResult } = await import('../src/main/domain/material/cleanResult.ts');
  const { mediatorFor } = await import('../src/main/presentation/compositionRoot.ts');
  const { SetListeningCommand } = await import('../src/main/application/subjects/commands/SetListening.ts');
  const { StartPracticeCommand } = await import('../src/main/application/practice/commands/StartPractice.ts');
  const { SubmitAnswerCommand } = await import('../src/main/application/practice/commands/SubmitAnswer.ts');
  const { NextTaskCommand } = await import('../src/main/application/practice/commands/NextTask.ts');
  const { ListenCommand } = await import('../src/main/application/practice/commands/Listen.ts');
  const { FinishPracticeCommand } = await import('../src/main/application/practice/commands/FinishPractice.ts');
  await setUp();
  await waitingJob('job-9', {
    subjectId: '',
    subject: '',
    suggestedSubject: 'Altgriechisch',
    result: cleanResult(GREEK_PAGE) as never,
  });
  await jobs.decide(KID, 'job-9', true, { name: 'Dorfsprache', color: '#8a4fd1' });
  const greek = (await storage.readKidFile(KID, 'subjects.json', [])).find((s) => s.name === 'Dorfsprache')!;
  assert.deepEqual(
    greek.languages?.map((l) => [l.tag, l.name, l.script, l.letters]),
    [['el-GR', 'Griechisch', 'Grek', ['ά', 'έ', 'ή']]],
  );

  const kid = mediatorFor('kid');
  const run = async (mode: 'flashcards' | 'mixed') => {
    const seen: string[] = [];
    let view = await kid.send(StartPracticeCommand, {
      kidId: KID,
      subjectId: greek.id,
      mode,
      wholeSubject: true,
    });
    while (view?.task) {
      const { task } = view;
      const words = await storage.readKidFile(KID, 'words.json', []);
      const heard = task.listen && (await kid.send(ListenCommand, { kidId: KID }));
      const text = heard?.lines[0].text;
      const asked = words.find((w) => JSON.stringify(task.question).includes(w.question));
      const meaning = words.find((w) => w.answer === text)?.question;
      const answer = heard ? (task.answerLang === 'el-GR' ? text! : (meaning ?? 'gross')) : asked!.answer;
      seen.push(heard ? (task.answerLang === 'el-GR' ? 'dictation' : meaning ? 'meaning' : 'text') : 'writing');
      if (task.listen)
        assert.ok(!/δάσος|λίμνη/.test(JSON.stringify(view)), 'the open task must not hold the heard text');
      const done = await kid.send(SubmitAnswerCommand, { kidId: KID, text: answer });
      assert.equal(done.outcome.ok, true, `${answer} for ${JSON.stringify(task.question)}`);
      view = done.answer!.view.hasNext ? await kid.send(NextTaskCommand, { kidId: KID }) : null;
    }
    await kid.send(FinishPracticeCommand, { kidId: KID });
    return seen.sort();
  };
  assert.deepEqual(await run('flashcards'), ['writing', 'writing'], 'listening is off until the parents turn it on');
  const { parentsLock } = await import('../src/main/infrastructure/auth/ParentsLock.ts');
  parentsLock.unlock();
  await kid.send(SetListeningCommand, { kidId: KID, subjectId: greek.id, on: true });
  const second = await run('flashcards');
  for (const kind of ['dictation', 'meaning']) assert.ok(second.includes(kind), `${kind} in ${second}`);
  assert.deepEqual(await run('mixed'), ['text']);
  const states = Object.keys(await storage.readKidFile(KID, 'learning.json', {}));
  assert.equal(states.filter((id) => id.endsWith('~hear-write')).length, 2);
});
