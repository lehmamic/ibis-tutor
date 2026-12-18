import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { feedbackNote, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { KidError } from '../../../domain/KidError.ts';
import { FILE_GONE, GetMaterialPromptQuery } from './GetMaterialPrompt.ts';

const KID = 'kim';
const ask = (w: ReturnType<typeof jobMediator>) =>
  w.mediator.send(GetMaterialPromptQuery, { kidId: KID, jobId: 'job-1' });

test('the material prompt shows only live topics and leads a merged goal topic on to the live one', async () => {
  const w = jobMediator({ status: 'running', file: 'material/scan.pdf' });
  w.topics.topics.push(topic('tp-old', 'fr', { mergedInto: 'tp-b' }), topic('tp-done', 'fr', { status: 'done' }));
  w.goals.of(KID).goals[0].scope.topicIds = ['tp-old'];
  const prompt = await ask(w);
  assert.deepEqual(prompt.context.subjects, [{ id: 'fr', name: 'Französisch' }]);
  assert.ok(!prompt.context.topics.some((t) => t.id === 'tp-old'));
  assert.deepEqual(
    prompt.context.topics.find((t) => t.id === 'tp-done'),
    { id: 'tp-done', subject: 'fr', name: 'tp-done', done: true },
  );
  assert.deepEqual(prompt.context.goals[0].topicIds, ['tp-b']);
  assert.deepEqual(prompt.files, ['material/scan.pdf']);
});

test('a goal without live topics gives its limit and aim, and the files of the material entry win over the job file', async () => {
  const w = jobMediator({ status: 'running', file: 'one.pdf', materialId: 'm-1' });
  w.goals.of(KID).goals[0].scope.topicIds = ['tp-gone'];
  w.goals.of(KID).goals[0].scope.limit = { text: 'Familie' };
  w.goals.of(KID).goals[0].aim = 'Ich kann meine Familie vorstellen.';
  w.content.materials.files.push({ id: 'm-1', source: 'file', files: ['a.jpg', 'b.jpg'], jobId: 'job-1', created: '' });
  const prompt = await ask(w);
  assert.equal(prompt.context.goals[0].limit, 'Familie');
  assert.equal(prompt.context.goals[0].aim, 'Ich kann meine Familie vorstellen.');
  assert.equal(prompt.context.goals[0].topicIds, undefined);
  assert.deepEqual(prompt.files, ['a.jpg', 'b.jpg']);
});

test('typed material needs no file, material without one fails with a message for the kid', async () => {
  assert.deepEqual((await ask(jobMediator({ status: 'running', text: 'la mère' }))).files, []);
  await assert.rejects(
    ask(jobMediator({ status: 'running', file: '' })),
    (e) => e instanceof KidError && e.message === FILE_GONE,
  );
});

test('each subject carries the ways from school', async () => {
  const w = jobMediator({ status: 'running', file: 'material/scan.pdf' });
  w.workspace.notes.files.set(KID, [feedbackNote({ topicId: 'tp-a' })]);
  const [fr] = (await ask(w)).context.subjects;
  assert.deepEqual(fr.schoolWays, [{ topicId: 'tp-a', topic: 'tp-a', way: STEP_WAY }]);
});

test('each subject names its languages, and says which one still lacks its rules', async () => {
  const w = jobMediator({ status: 'running', file: 'material/scan.pdf' });
  w.subjects.subjects[0].languages = [
    { tag: 'el-GR', name: 'Griechisch', letters: ['ά'] },
    { tag: 'it-IT', name: 'Italienisch' },
  ];
  const [subject] = (await ask(w)).context.subjects;
  assert.deepEqual(subject.languages, [
    { tag: 'el-GR', described: true },
    { tag: 'it-IT', described: false },
  ]);
});
