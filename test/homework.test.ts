import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { FakeAgent, replyJson } from './fakes/FakeAgent.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

const home = await useTempIbisHome('ibis-homework-');
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const jobs = await import('./fakes/jobs.ts');
const { mediatorFor, plugInAgent } = await import('../src/main/presentation/compositionRoot.ts');
const { UploadHomeworkCommand } = await import('../src/main/application/material/commands/UploadHomework.ts');

const KID = 'kim-homework';
const SOLUTION = '6.15';
const SECRET = 'Noa Beispiel';

const check = (result: string) => ({ way: 'reverse', result });
const sum = (question: string, solution: string) => ({
  topic: 'Addieren',
  level: 1,
  kind: 'number',
  question: [question],
  solutions: [solution],
  explain: '',
  hint: '',
  check: check(solution),
});

// Why so talkative: the agent ignores the order and answers solutions and private details; the app must drop them.
const homeworkAnswer = {
  title: `Name: ${SECRET}, Dezimalzahlen`,
  subject: 'ma',
  suggestedTopic: 'Dezimalzahlen',
  summary: `1a gibt ${SOLUTION}`,
  stumblingBlocks: [`richtig wäre ${SOLUTION}`],
  mistakes: [{ question: '3.4 + 2.75', given: '5.79', label: 'placeValue', correction: SOLUTION }],
  tasks: [
    {
      n: '1a',
      question: `Name: ${SECRET}\n3.4 + 2.75 = ${SOLUTION}`,
      reading: 'clear',
      work: '3.4 + 2.75 = 5.79',
      solutions: [SOLUTION],
      check: check(SOLUTION),
      explain: `Es gibt ${SOLUTION}.`,
      hint: `Fast ${SOLUTION}`,
    },
    { n: '1b', question: '0.8 + 1.36 =', reading: 'unsure', readingNote: '0.8 oder 0.3' },
  ],
};
const exercisesAnswer = {
  kind: 'exercises',
  tasks: [sum('2.75 + 3.4 = ?', SOLUTION), sum('1.2 + 4.31 = ?', '5.51')],
};

const agent = new FakeAgent(replyJson(({ kind }) => (kind === 'exercises' ? exercisesAnswer : homeworkAnswer)));
plugInAgent(agent);

const jobWith = async (kind: string, status: string) => {
  for (let i = 0; i < 200; i++) {
    const job = (await jobs.inbox(KID)).find((j) => j.kind === kind);
    if (job?.status === status) return job;
    if (job?.status === 'failed') assert.fail(job.error);
    await new Promise((r) => setTimeout(r, 20));
  }
  return assert.fail(`no ${kind} job became ${status}`);
};

async function filesWith(text: string, folder = home): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) found.push(...(await filesWith(text, file)));
    else if (entry.isFile() && (await fs.readFile(file, 'utf8')).includes(text)) found.push(file);
  }
  return found;
}

test('a homework photo helps the kid and its solution reaches no file, no tool and no exercise', async () => {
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
  ]);
  await mediatorFor('kid').send(UploadHomeworkCommand, {
    kidId: KID,
    files: [{ name: 'blatt.jpg', bytes: new Uint8Array([0xff, 0xd8, 0xff]).buffer }],
    ask: 'Nummer 1a',
  });

  const waiting = await jobWith('photo-reading', 'waiting');
  assert.match(agent.asked[0].instructions, /section "Homework photo"/);
  assert.deepEqual(await filesWith(SOLUTION), [], 'no file holds the solution');
  assert.deepEqual(await filesWith(SECRET), [], 'no file holds the private details');
  assert.deepEqual(
    waiting.homework?.reading?.tasks.map((t) => [t.n, t.question, t.reading, t.work]),
    [
      ['1a', '3.4 + 2.75 =', 'clear', '3.4 + 2.75 = 5.79'],
      ['1b', '0.8 + 1.36 =', 'unsure', undefined],
    ],
  );
  assert.deepEqual(await storage.readKidFile(KID, 'tasks.json', []), []);

  await jobs.decide(KID, waiting.id, true);
  const exercises = await jobWith('exercises', 'waiting');
  assert.match(agent.asked[1].prompt, /3\.4 \+ 2\.75 =/);
  assert.deepEqual(
    exercises.result?.tasks.map((t) => t.question),
    [['1.2 + 4.31 = ?']],
    'an exercise with the numbers of the homework is dropped',
  );
  assert.equal(exercises.result?.repeated, 1);
  assert.deepEqual(await filesWith(SOLUTION), []);

  await jobs.decide(KID, exercises.id, true);
  const tasks = await storage.readKidFile(KID, 'tasks.json', []);
  assert.deepEqual(
    tasks.map((t) => t.solutions),
    [['5.51']],
  );
  assert.equal(tasks[0].topicId, exercises.topicId);
});
