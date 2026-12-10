import assert from 'node:assert/strict';
import { test } from 'node:test';

import { practiceWithPlan } from '../../../../../test/fakes/practice.ts';
import { NextTaskCommand } from './NextTask.ts';
import { StartPracticeCommand } from './StartPractice.ts';

const KID = 'kim';

test('after an answer the next task is another one of the scope', async () => {
  const w = practiceWithPlan();
  const first = await w.send(StartPracticeCommand, { kidId: KID, subjectId: 'fr', mode: 'mixed', topicId: 'tp-a' });
  await w.answer(true);
  const second = await w.send(NextTaskCommand, { kidId: KID });
  assert.notEqual(w.question(second), w.question(first));
});

test('without a running practice there is no next task', async () => {
  const w = practiceWithPlan();
  await assert.rejects(w.send(NextTaskCommand, { kidId: KID }), /Übung/);
});
