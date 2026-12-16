import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FinishSessionCommand } from '../src/main/application/ibis/commands/FinishSession.ts';
import { GetPracticeRoundCommand } from '../src/main/application/ibis/commands/GetPracticeRound.ts';
import { ProposeMethodCommand } from '../src/main/application/ibis/commands/ProposeMethod.ts';
import { ShowTaskCommand } from '../src/main/application/ibis/commands/ShowTask.ts';
import { GetNextRoundQuery } from '../src/main/application/ibis/queries/GetNextRound.ts';
import { FinishPracticeCommand } from '../src/main/application/practice/commands/FinishPractice.ts';
import { NextTaskCommand } from '../src/main/application/practice/commands/NextTask.ts';
import { StartPracticeCommand } from '../src/main/application/practice/commands/StartPractice.ts';
import { GetTopicStatsQuery } from '../src/main/application/topics/queries/GetTopicStats.ts';
import { ComposeWorksheetCommand } from '../src/main/application/worksheets/commands/ComposeWorksheet.ts';
import { RecordWorksheetCheckCommand } from '../src/main/application/worksheets/commands/RecordWorksheetCheck.ts';
import { ibisWorld, KID } from './fakes/ibis.ts';
import { sampleMethod } from './fakes/methods.ts';
import { practiceWithPlan } from './fakes/practice.ts';
import { topicMediator } from './fakes/topics.ts';
import { topic } from './fakes/topics.ts';
import { photoAnswer, worksheetMediator } from './fakes/worksheets.ts';

// Why this file: a second method must pass through practice, tools and worksheets without any change to them.
const useSample = (topics: { id: string; method?: string }[], id = 'tp-a') => {
  topics.find((t) => t.id === id)!.method = sampleMethod.id;
};

test('practice alone follows the method of the topic, and one right answer secures an item of the sample method', async () => {
  const w = practiceWithPlan();
  useSample(w.topics.topics);
  const start = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  assert.equal(w.question(start), 'a2', 'the last task first');
  await w.answer(true);
  await w.send(NextTaskCommand, { kidId: KID });
  await w.answer(true);
  await w.send(FinishPracticeCommand, { kidId: KID });
  assert.deepEqual(Object.keys(w.record.content.states).sort(), ['a1', 'a2']);
  const secured = w.raised().find((e) => e.type === 'TopicSecured');
  assert.equal((secured as { method?: string } | undefined)?.method, sampleMethod.name);
});

test('Ibis proposes the sample method and gets its round in the talk and in the practice', async () => {
  const w = ibisWorld();
  await w.tool(ProposeMethodCommand, { topicId: 'tp-a', method: sampleMethod.id }, w.talk);
  const round = await w.as('ibis').send(GetNextRoundQuery, { kidId: KID, subjectId: 'fr', topicId: 'tp-a' });
  assert.deepEqual(
    round.items.map((x) => ['wordId' in x ? x.wordId : x.taskId, x.method]),
    [
      ['a2', sampleMethod.name],
      ['a1', sampleMethod.name],
      ['w-a', sampleMethod.name],
    ],
  );
  await w.start({ topicId: 'tp-a' });
  assert.match(w.host.practices.at(-1)!.intro, /Letztes zuerst/);
  const own = await w.tool(GetPracticeRoundCommand, {});
  assert.deepEqual(
    own.items.map((x) => ('wordId' in x ? x.wordId : x.taskId)),
    ['a2', 'a1', 'w-a'],
  );
  await w.tool(ShowTaskCommand, { taskId: 'a2' });
  await w.tool(FinishSessionCommand, { summary: 'Gut.' });
});

test('a worksheet holds the round of the sample method, and its check moves the learning state', async () => {
  const { w, ws, mediator } = worksheetMediator();
  useSample(w.topics.topics);
  w.actor.actor = 'ibis';
  const made = await mediator.send(ComposeWorksheetCommand, {
    kidId: KID,
    sheet: { topicId: 'tp-a', subject: 'fr', count: 4 },
  });
  const sheet = ws.worksheets.files.get(made.id)!;
  assert.deepEqual(
    sheet.tasks.map((t) => t.id),
    ['t-5', 't-4', 't-3', 't-2'],
  );
  ws.worksheets.files.set(made.id, { ...sheet, status: 'returned', scans: ['x-scan.jpg'] });
  w.actor.actor = 'app';
  await mediator.send(RecordWorksheetCheckCommand, {
    kidId: KID,
    sheetId: made.id,
    answer: photoAnswer(sheet, [true, true, false, null]),
  });
  const { states } = w.record.content;
  assert.deepEqual(
    ['t-5', 't-4', 't-3', 't-2'].map((id) => states[id]?.streak),
    [1, 1, 0, undefined],
  );
});

test('the progress of a topic is what its method says', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a', 'fr', { method: sampleMethod.id }));
  w.content.words.push({ id: 'w-1', subject: 'fr', question: 'q', answer: 'a', topicId: 'tp-a' });
  w.states['w-1'] = { box: 1, streak: 1, last: null };
  const stats = await w.as('kid').send(GetTopicStatsQuery, { kidId: KID });
  assert.deepEqual(stats['tp-a'].state, {
    method: sampleMethod.name,
    phase: 'maintain',
    phaseLabel: 'Halten',
    total: 1,
    practised: 1,
    neverPractised: 0,
    inProgress: 0,
    due: 0,
    secure: 1,
    dueSecure: 0,
  });
});
