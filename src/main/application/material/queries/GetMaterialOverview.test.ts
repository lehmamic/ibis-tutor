import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, LIVE_CONVERSATIONS, TODAY } from '../../../../../test/fakes/goals.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { GetMaterialOverviewQuery, GetMaterialOverviewQueryHandler } from './GetMaterialOverview.ts';

const KID = 'kim';

function overview() {
  const { w, mw, events } = materialMediator();
  const mediator = createMediator(
    [register(GetMaterialOverviewQuery, new GetMaterialOverviewQueryHandler(mw.materialDeps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events,
      eventHandlers: [],
    }),
  );
  return { w, mw, mediator };
}

test('the overview is for parents only', async () => {
  const { w, mediator } = overview();
  await assert.rejects(mediator.send(GetMaterialOverviewQuery, { kidId: KID }), /Eltern/);
  w.actor.parentsOpen = true;
  assert.deepEqual(await mediator.send(GetMaterialOverviewQuery, { kidId: KID }), []);
});

test('the overview is built from the repositories: subject, topic, title and solve rate', async () => {
  const { w, mw, mediator } = overview();
  w.actor.parentsOpen = true;
  w.topics.topics.push(topic('tp-fam', 'fr', { name: 'Familie' }));
  w.jobs.files.set('job-1', waitingJob('job-1', { status: 'approved', topicId: 'tp-fam', materialId: 'm-1' }));
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Familie', jobId: 'job-1', created: TODAY });
  w.content.repository.tasks = [{ ...w.content.repository.tasks[0], id: 't-1', materialId: 'm-1' } as never];
  w.record.sessions.push({
    subject: 'fr',
    mode: 'mixed',
    date: `${TODAY}T09:00:00.000Z`,
    total: 2,
    correct: 1,
    stars: 15,
    tasks: [
      { topic: 'Familie', level: 1, correct: true, attempts: 1, taskId: 't-1' },
      { topic: 'Familie', level: 1, correct: false, attempts: 1, taskId: 't-1' },
    ],
  });
  const [subject] = await mediator.send(GetMaterialOverviewQuery, { kidId: KID });
  assert.equal(subject.subject, 'Französisch');
  assert.deepEqual(
    subject.topics.map((t) => [t.topic, t.entries.map((e) => [e.id, e.title, e.solveRate])]),
    [['Familie', [['m-1', 'Unité 2', 0.5]]]],
  );
});
