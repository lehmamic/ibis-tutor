import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { GetLearnerQuery } from './GetLearner.ts';

test('the learner shows the kid and, in a topic practice, only the topics of this session', async () => {
  const w = ibisWorld();
  await w.start({ topicId: 'tp-a' });
  const learner = (await w.tool(GetLearnerQuery, {})) as {
    kid: { nickname: string };
    thisSession: { onlyTopics?: string[] };
    subjects: { id: string; tasks: number; words: number; mission: string | null; openGaps: number }[];
  };
  assert.equal(learner.kid.nickname, 'Kim');
  assert.deepEqual(learner.thisSession.onlyTopics, ['tp-a']);
  const fr = learner.subjects.find((s) => s.id === 'fr')!;
  assert.deepEqual([fr.tasks, fr.words, fr.mission, fr.openGaps], [2, 1, null, 2]);
  await assert.rejects(w.tool(GetLearnerQuery, {}, w.talk), /This conversation has ended/);
});
