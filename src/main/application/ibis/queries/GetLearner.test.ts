import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { feedbackNote, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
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

test('each subject names the ways from school', async () => {
  const w = ibisWorld();
  w.workspace.notes.files.set('kim', [feedbackNote({ topicId: 'tp-a' })]);
  await w.start({ topicId: 'tp-a' });
  const learner = (await w.tool(GetLearnerQuery, {})) as { subjects: { id: string; schoolWays: { way: string }[] }[] };
  assert.deepEqual(
    learner.subjects.find((s) => s.id === 'fr')!.schoolWays.map((s) => s.way),
    [STEP_WAY],
  );
});
