import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addMaterial, topicDeps } from '../../../../../test/fakes/topics.ts';
import type { TopicMerged } from '../../../domain/topics/events.ts';
import { ContentFollowsTopicMerge } from './ContentFollowsTopicMerge.ts';

const KID = 'kim';

const merged: TopicMerged = {
  type: 'TopicMerged',
  fromId: 'tp-a',
  fromName: 'A',
  intoId: 'tp-b',
  intoName: 'B',
  reason: 'kid',
};

async function handle(w: ReturnType<typeof topicDeps>): Promise<void> {
  w.content.repository.begin(KID);
  w.content.jobRepository.begin(KID);
  await new ContentFollowsTopicMerge(w.content.repository, w.content.jobRepository).handle(KID, merged);
  await w.content.repository.commit(KID);
  await w.content.jobRepository.commit(KID);
  w.content.repository.end(KID);
  w.content.jobRepository.end(KID);
}

test('tasks and waiting jobs of the merged topic move to the topic it was merged into', async () => {
  const w = topicDeps();
  addMaterial(w.content, 'm-1', 'fr', 'tp-a');
  addMaterial(w.content, 'm-2', 'fr', 'tp-c');
  await handle(w);
  assert.deepEqual(
    w.content.tasks.map((t) => t.topicId),
    ['tp-b', 'tp-c'],
  );
  assert.deepEqual(
    w.content.jobs.map((j) => j.topicId),
    ['tp-b', 'tp-c'],
  );
});

test('a running job keeps its topic, the runner saves it later', async () => {
  const w = topicDeps();
  addMaterial(w.content, 'm-1', 'fr', 'tp-a', 'running');
  await handle(w);
  assert.equal(w.content.jobs[0].topicId, 'tp-a');
});
