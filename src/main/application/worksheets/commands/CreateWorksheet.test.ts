import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { FRENCH, heardWord, listeningQuestion } from '../../../../../test/fakes/listening.ts';
import { subject } from '../../../../../test/fakes/subjects.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { sheetTask, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { REPEATS_HOMEWORK } from '../../methods/homeworkNow.ts';
import { makeWorksheet, TOO_FEW_BESIDE_HOMEWORK } from '../makeWorksheet.ts';
import { CreateWorksheetCommand } from './CreateWorksheet.ts';

const KID = 'kim';

test('the kid makes a sheet by the rule: it is saved, its PDF opens, and Ibis hears about it', async () => {
  const { ws, mediator, raised } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, stepId: 's-1' });
  assert.equal(sheet.stepId, 's-1');
  assert.ok(ws.worksheets.files.has(sheet.id));
  assert.deepEqual(ws.opened, [sheet.id + '.pdf']);
  assert.deepEqual(raised(), ['WorksheetMade']);
});

test('the PDF is written and opened only after the sheet is saved', async () => {
  const { ws, mediator, w } = worksheetMediator();
  const seen: string[] = [];
  const commit = ws.files.commit.bind(ws.files);
  ws.files.commit = async (kidId: string) => {
    seen.push('pdf written');
    await commit(kidId);
  };
  ws.worksheetDeps.opener.open = () => {
    seen.push('opened');
  };
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, stepId: 's-1' });
  assert.deepEqual(
    [seen, ws.files.pdfs],
    [
      ['pdf written', 'opened'],
      [sheet.id, sheet.id + '-solutions'],
    ],
  );
  w.jobs.commit = async () => {
    throw new Error('disk full');
  };
  seen.length = 0;
  await assert.rejects(mediator.send(CreateWorksheetCommand, { kidId: KID, stepId: 's-1' }), /disk full/);
  assert.deepEqual(
    [seen, ws.files.pdfs],
    [[], [sheet.id, sheet.id + '-solutions']],
    'a failed save writes no PDF and opens nothing',
  );
});

test('a free sheet on one topic in Halten holds only tasks of this topic', async () => {
  const { w, mediator } = worksheetMediator();
  w.topics.topics.push(topic('tp-b'));
  w.content.repository.tasks.push(...[6, 7, 8, 9].map((i) => sheetTask(i, { topicId: 'tp-b', topic: 'Zahlen' })));
  const secure = { box: 5, streak: 0, last: TODAY, counted: TODAY };
  w.record.content.states = Object.fromEntries([1, 2, 3, 4, 5].map((i) => ['t-' + i, secure]));
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, topicId: 'tp-a' });
  assert.equal(sheet.topicId, 'tp-a');
  assert.deepEqual(new Set(sheet.tasks.map((t) => t.topicId)), new Set(['tp-a']));
});

test('a sheet by the rule without an area takes the practice test planned today, with its title and as a test', async () => {
  const { w, mediator } = worksheetMediator();
  const plan = w.goals.of(KID).plan;
  plan[0] = { ...plan[0], date: TODAY, kind: 'practiceTest', title: 'Probe' };
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  assert.deepEqual([sheet.stepId, sheet.title, sheet.test], ['s-1', 'Probe', true]);
});

test('a sheet has two pages of tasks, or as many pages as the parents set', async () => {
  const { w, mediator } = worksheetMediator();
  w.content.repository.tasks = Array.from({ length: 70 }, (_, i) => sheetTask(i + 1));
  assert.equal((await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' })).tasks.length, 30);
  w.settings.amounts = { ...w.settings.amounts, pagesPerSheet: 3 };
  assert.equal((await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' })).tasks.length, 45);
});

test('a sheet on paper holds nothing to listen to', async () => {
  const { w, mediator } = worksheetMediator();
  w.subjects.subjects = [subject('fr', 'Französisch', { languages: [FRENCH], listening: true })];
  const { repository } = w.content;
  repository.tasks = [1, 3, 4, 5].map((i) => sheetTask(i));
  repository.tasks.push({ ...sheetTask(2), listen: listeningQuestion('q').listen });
  repository.words = [heardWord('w1', 'der Wald', 'la forêt')];
  w.record.content.states = { w1: { box: 1, streak: 0, last: TODAY } };
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  assert.deepEqual(sheet.tasks.map((t) => t.id).sort(), ['t-1', 't-3', 't-4', 't-5', 'word-w1']);
  assert.ok(sheet.tasks.every((t) => !t.listen && !t.direction));
});

test('a sheet leaves out the tasks of the open homework', async () => {
  const { w, mediator } = worksheetMediator();
  w.jobs.files.set('job-hw', homeworkJob(['Wort 2']));
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, topicId: 'tp-a' });
  assert.deepEqual(sheet.tasks.map((t) => t.id).sort(), ['t-1', 't-3', 't-4', 't-5']);
  w.jobs.files.set('job-hw', homeworkJob(['Wort 2', 'Wort 3']));
  await assert.rejects(mediator.send(CreateWorksheetCommand, { kidId: KID, topicId: 'tp-a' }), {
    message: TOO_FEW_BESIDE_HOMEWORK,
  });
});

test('a variant on a sheet must not have the numbers of the open homework', async () => {
  const { w, ws } = worksheetMediator();
  w.jobs.files.set('job-hw', homeworkJob(['3 + 4 =']));
  const variant = { baseTaskId: 't-1', question: ['Was gibt 4 + 3?'], solutions: ['7'], hint: '', explain: '' };
  await assert.rejects(
    makeWorksheet(ws.worksheetDeps, KID, { subject: 'fr', title: '', topicId: 'tp-a', variants: [variant] }),
    { message: REPEATS_HOMEWORK.message },
  );
});
