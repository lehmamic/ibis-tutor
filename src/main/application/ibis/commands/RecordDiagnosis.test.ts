import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { ActInPracticeCommand } from './ActInPractice.ts';
import { FinishSessionCommand } from './FinishSession.ts';
import { ONLY_MATHS, RecordDiagnosisCommand } from './RecordDiagnosis.ts';
import { ShowTaskCommand } from './ShowTask.ts';

const diagnosis = { label: 'placeValue' as const, step: 'vergleicht 45 mit 5 statt die Zehntel' };

async function afterAnswer(taskId: string, text: string) {
  const w = ibisWorld();
  const episode = await w.start({ topicId: taskId.startsWith('m') ? 'tp-m' : 'tp-a' });
  await w.tool(ShowTaskCommand, { taskId });
  await w.as('kid').send(ActInPracticeCommand, { kidId: KID, action: { type: 'answer', text } });
  return { w, episode };
}

test('the first wrong step of a maths mistake is saved with the session and its label becomes the tag', async () => {
  const { w, episode } = await afterAnswer('m1', 'falsch');
  await w.tool(RecordDiagnosisCommand, diagnosis);
  assert.deepEqual(episode.said, []);
  await w.tool(FinishSessionCommand, { summary: 'Gut.' });
  const [task] = w.record.sessions[0].tasks;
  assert.deepEqual(task.diagnosis, diagnosis);
  assert.equal(task.tag, 'Stellenwert');
});

test('a right answer, an unknown task and a mistake outside maths are refused', async () => {
  const right = await afterAnswer('m1', 'sol-m1');
  await assert.rejects(right.w.tool(RecordDiagnosisCommand, diagnosis), /no wrong answer/);
  await assert.rejects(right.w.tool(RecordDiagnosisCommand, { ...diagnosis, shownId: 's9' }), /Unknown shownId/);
  const french = await afterAnswer('a1', 'falsch');
  await assert.rejects(french.w.tool(RecordDiagnosisCommand, diagnosis), { message: ONLY_MATHS });
});

test('an unknown label never reaches the practice', async () => {
  const { w } = await afterAnswer('m1', 'falsch');
  await assert.rejects(w.tool(RecordDiagnosisCommand, { ...diagnosis, label: 'magic' as never }));
});
