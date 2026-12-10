import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { ShowTaskCommand } from './ShowTask.ts';
import { StartIbisPracticeCommand } from './StartIbisPractice.ts';

test('a practice for a subject hands the panel to a new practice episode with its intro', async () => {
  const w = ibisWorld();
  const episode = await w.start({ subjectId: 'fr' });
  assert.match(episode.intro, /Subject: Französisch \(id fr\)/);
  assert.match(episode.intro, /ibis:practice-session/);
  assert.equal(episode.view.subject?.id, 'fr');
  assert.equal(episode.startedAt, (await w.practices.load(KID, 'ibis'))?.info.startedAt);
});

test('a practice for a plan step practises only the topics of its goal', async () => {
  const w = ibisWorld();
  const episode = await w.start({ stepId: 's-1' });
  const practice = (await w.practices.load(KID, 'ibis'))!;
  assert.deepEqual(practice.info.topicIds, ['tp-a']);
  assert.equal(practice.info.goalId, 'g-1');
  assert.match(episode.intro, /plan step "Üben"/);
});

test('a topic without anything to practise is said, never widened by itself', async () => {
  const w = ibisWorld();
  w.record.content.tasks = w.record.content.tasks.filter((t) => t.topicId !== 'tp-b');
  w.record.content.words = w.record.content.words.filter((x) => x.topicId !== 'tp-b');
  await assert.rejects(w.start({ topicId: 'tp-b' }), /noch nichts zum Üben/);
  await assert.rejects(w.start({ topicId: 'tp-gone' }), /gibt es nicht mehr/);
  assert.equal(w.host.practice(), null);
});

test('a new practice saves the answers of the one before and ends its conversation', async () => {
  const w = ibisWorld();
  const first = await w.start();
  await w.tool(ShowTaskCommand, { taskId: 'a1' });
  (await w.practices.load(KID, 'ibis'))!.answer('sol-a1');
  await w.as('kid').send(StartIbisPracticeCommand, { kidId: KID, start: { subjectId: 'fr' } });
  assert.equal(w.record.sessions.length, 1);
  await assert.rejects(w.tool(ShowTaskCommand, { taskId: 'a1' }, first), /This conversation has ended/);
});
