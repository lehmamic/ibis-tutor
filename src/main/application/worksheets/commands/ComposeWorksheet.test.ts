import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { subject } from '../../../../../test/fakes/subjects.ts';
import { sheetTask, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { checkTaskAnswer } from '../../../domain/practice/checkTaskAnswer.ts';
import { ComposeWorksheetCommand } from './ComposeWorksheet.ts';

const KID = 'kim';

test('a sheet Ibis puts together is saved without news for Ibis; a base outside the round is an error for Ibis and saves nothing', async () => {
  const { w, ws, mediator, raised } = worksheetMediator();
  w.actor.actor = 'ibis';
  await assert.rejects(
    mediator.send(ComposeWorksheetCommand, {
      kidId: KID,
      sheet: {
        subject: 'fr',
        variants: [{ baseTaskId: 'nope', question: ['Wort 9'], solutions: ['mot9'], hint: '', explain: '' }],
      },
    }),
    /nope is not in it. Call next_round/,
  );
  assert.equal(ws.worksheets.files.size, 0);
  const made = await mediator.send(ComposeWorksheetCommand, {
    kidId: KID,
    sheet: { stepId: 's-1', count: 4 },
  });
  assert.deepEqual([made.tasks, made.opened], [4, true]);
  assert.equal(ws.worksheets.files.get(made.id)?.title, 'Blatt');
  assert.deepEqual(raised(), []);
  assert.deepEqual(ws.news, ['plan']);
});

test('a sheet Ibis asks for without an area takes the practice test planned today, with its title and as a test', async () => {
  const { w, ws, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  const plan = w.goals.of(KID).plan;
  plan[0] = { ...plan[0], date: TODAY, kind: 'practiceTest', title: 'Probe' };
  const made = await mediator.send(ComposeWorksheetCommand, { kidId: KID, sheet: { subject: 'fr' } });
  const sheet = ws.worksheets.files.get(made.id)!;
  assert.deepEqual([sheet.stepId, sheet.title, sheet.test, made.test], ['s-1', 'Probe', true, true]);
});

test('a free test sheet Ibis asks for follows its minutes, as next_round with for sheet and test plans it', async () => {
  const { w, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  w.content.repository.tasks = Array.from({ length: 40 }, (_, i) => sheetTask(i + 1));
  const made = await mediator.send(ComposeWorksheetCommand, {
    kidId: KID,
    sheet: { subject: 'fr', wholeSubject: true, test: true, minutes: 20 },
  });
  assert.deepEqual([made.tasks, made.test], [10, true]);
});

test('a full sheet with extra variants of one task drops tasks from the end and never holds more than 60 tasks', async () => {
  const { w, ws, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  w.content.repository.tasks = Array.from({ length: 60 }, (_, i) => sheetTask(i + 1));
  const variant = (n: number) => ({
    baseTaskId: 't-1',
    question: ['Wort 1 ' + n],
    solutions: ['mot1 ' + n],
    hint: '',
    explain: '',
  });
  const made = await mediator.send(ComposeWorksheetCommand, {
    kidId: KID,
    sheet: { subject: 'fr', wholeSubject: true, count: 60, variants: [variant(1), variant(2), variant(3)] },
  });
  const tasks = ws.worksheets.files.get(made.id)!.tasks;
  assert.equal(tasks.length, 60);
  assert.deepEqual(
    tasks.filter((t) => t.id.startsWith('t-1~w')).map((t) => t.id),
    ['t-1~w1', 't-1~w2', 't-1~w3'],
  );
});

test('a variant on a sheet is marked by the rules of its language, like the task it comes from', async () => {
  const { w, ws, mediator } = worksheetMediator();
  w.actor.actor = 'ibis';
  const russian = { tag: 'ru-RU', name: 'Russisch', equalLetters: [['ё', 'е']] };
  w.subjects.subjects = [subject('fr', 'Russisch', { languages: [russian] })];
  w.content.repository.tasks = [1, 2, 3, 4].map((i) => sheetTask(i, { answerLang: 'ru-RU' }));
  const made = await mediator.send(ComposeWorksheetCommand, {
    kidId: KID,
    sheet: {
      subject: 'fr',
      wholeSubject: true,
      variants: [{ baseTaskId: 't-1', question: ['der Igel'], solutions: ['ёжик'], hint: '', explain: '' }],
    },
  });
  const tasks = ws.worksheets.files.get(made.id)!.tasks;
  const variant = tasks.find((t) => t.id === 't-1~w1')!;
  assert.deepEqual(variant.rules, tasks.find((t) => t.id === 't-2')!.rules);
  assert.equal(checkTaskAnswer(variant, 'ежик').ok, true);
});
