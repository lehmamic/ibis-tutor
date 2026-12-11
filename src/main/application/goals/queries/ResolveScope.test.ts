import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import type { Job } from '../../../domain/material/types.ts';
import { AddGoalCommand } from '../commands/AddGoal.ts';
import { UpdateGoalCommand } from '../commands/UpdateGoal.ts';
import { ResolveScopeQuery } from './ResolveScope.ts';

const KID = 'kim';

function world() {
  const w = goalMediator();
  w.topics.topics.push(
    { id: 'tp-u2', subject: 'fr', name: 'Unité 2', status: 'active', created: TODAY },
    { id: 'tp-u1', subject: 'fr', name: 'Unité 1', status: 'done', created: TODAY },
  );
  w.materials.files.push(
    { id: 'm-72', source: 'file', files: ['a.jpg'], jobId: 'job-72', created: TODAY },
    { id: 'm-10', source: 'file', files: ['b.jpg'], jobId: 'job-10', created: TODAY },
  );
  const job = (id: string, title: string, topicId: string) =>
    ({ id, kind: 'material', status: 'approved', subjectId: 'fr', topicId, title }) as unknown as Job;
  w.materials.jobs.push(job('job-72', 'Vocabulaire S. 72/73', 'tp-u2'), job('job-10', 'Unité 1', 'tp-u1'));
  const word = (id: string, materialId: string, topicId: string) => ({
    id,
    subject: 'fr',
    question: id,
    answer: id,
    materialId,
    topicId,
    topic: 'Famille',
  });
  w.content.words.push(word('w-1', 'm-72', 'tp-u2'), word('w-2', 'm-72', 'tp-u2'), word('w-3', 'm-10', 'tp-u1'));
  return w;
}

const limit = { text: 'nur Voci S. 72–73', kinds: ['words'], materialIds: ['m-72'] };

test('resolve_scope shows what a limit holds and saves nothing', async () => {
  const w = world();
  const r = await w
    .as('ibis')
    .send(ResolveScopeQuery, { kidId: KID, subjectId: 'fr', scope: { topicIds: ['tp-u2'], limit } });
  assert.deepEqual([r.words, r.tasks, r.resolved, r.limitText], [2, 0, true, 'nur Voci S. 72–73']);
  assert.deepEqual(r.materials, [{ materialId: 'm-72', title: 'Vocabulaire S. 72/73', words: 2, tasks: 0 }]);
  assert.deepEqual(r.topics, [{ id: 'tp-u2', name: 'Unité 2' }]);
  assert.deepEqual([w.files().goals, w.told()], [[], []]);
  const gap = await w.as('ibis').send(ResolveScopeQuery, {
    kidId: KID,
    subjectId: 'fr',
    scope: { topicIds: ['tp-u2'], limit: { text: 'S. 74', materialIds: ['m-10'] } },
  });
  assert.deepEqual(gap.gaps, { materialIds: ['m-10'], tags: [], unknownMaterialIds: [], empty: true });
  await assert.rejects(
    w.as('ibis').send(ResolveScopeQuery, { kidId: KID, subjectId: 'fr', scope: { topicIds: ['tp-gone'] } }),
    /Unknown topic tp-gone/,
  );
});

test('a resolved limit is saved only when it holds something; a finished topic may be in the scope', async () => {
  const w = world();
  const add = (scope: object) =>
    w
      .as('ibis')
      .send(AddGoalCommand, { kidId: KID, title: 'Voci', subject: 'fr', kind: 'exam', date: '2026-12-12', scope });
  await assert.rejects(add({ topicIds: ['tp-u2'], limit: { text: 'S. 74', materialIds: ['m-10'] } }), /note_gap/);
  await assert.rejects(add({ topicIds: ['tp-u2'], limit: { text: '', kinds: ['words'] } }), /kid's own words/);
  assert.deepEqual(w.files().goals, []);
  const { goal } = await add({ topicIds: ['tp-u1'], limit: { text: 'Unité 1', materialIds: ['m-10'] } });
  assert.deepEqual(goal.scope, { topicIds: ['tp-u1'], limit: { text: 'Unité 1', materialIds: ['m-10'] } });
});

test("the kid's new words open the limit again; a change of topics that no longer fits reopens it too", async () => {
  const w = world();
  const { goal } = await w.as('ibis').send(AddGoalCommand, {
    kidId: KID,
    title: 'Voci',
    subject: 'fr',
    kind: 'exam',
    date: '2026-12-12',
    aim: 'Am 12.12. kann ich alle 2 Wörter.',
    scope: { topicIds: ['tp-u2'], limit },
  });
  assert.equal(goal.aim, 'Am 12.12. kann ich alle 2 Wörter.');
  const same = await w.as('kid').send(UpdateGoalCommand, {
    kidId: KID,
    goalId: goal.id,
    scope: { topicIds: ['tp-u2'], limit: { text: 'nur Voci S. 72–73' } },
  });
  assert.deepEqual(same.scope.limit, { text: 'nur Voci S. 72–73', kinds: ['words'], materialIds: ['m-72'] });
  const moved = await w
    .as('kid')
    .send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, scope: { topicIds: ['tp-u1'] } });
  assert.deepEqual(moved.scope, { topicIds: ['tp-u1'], limit: { text: 'nur Voci S. 72–73' } });
  const reworded = await w.as('ibis').send(UpdateGoalCommand, {
    kidId: KID,
    goalId: goal.id,
    scope: { topicIds: ['tp-u2'], limit },
  });
  assert.equal(reworded.scope.limit?.materialIds?.[0], 'm-72');
  const fresh = await w.as('kid').send(UpdateGoalCommand, {
    kidId: KID,
    goalId: goal.id,
    scope: { topicIds: ['tp-u2'], limit: { text: 'nur S. 72' } },
  });
  assert.deepEqual(fresh.scope.limit, { text: 'nur S. 72' });
  await assert.rejects(
    w.as('ibis').send(UpdateGoalCommand, {
      kidId: KID,
      goalId: goal.id,
      scope: { topicIds: ['tp-u1'], limit: { ...limit, text: 'nur S. 72' } },
    }),
    /note_gap/,
  );
});

test('two goals over the same words store no learning state of their own', async () => {
  const w = world();
  const add = (title: string) =>
    w.as('ibis').send(AddGoalCommand, {
      kidId: KID,
      title,
      subject: 'fr',
      kind: 'exam',
      date: '2026-12-12',
      scope: { topicIds: ['tp-u2'], limit },
    });
  const [a, b] = [await add('Voci-Test'), await add('Unité-Prüfung')];
  const fields = ['aim', 'appointmentId', 'created', 'id', 'kind', 'scope', 'status', 'subject', 'targetDate', 'title'];
  for (const { goal } of [a, b])
    assert.deepEqual(
      Object.keys(goal).filter((k) => !fields.includes(k)),
      [],
      'no cards, sessions or levels on the goal',
    );
  assert.equal(w.files().goals.length, 2);
});

test('editing only the date keeps a resolved limit, even when its material is gone meanwhile', async () => {
  const w = world();
  const { goal } = await w.as('ibis').send(AddGoalCommand, {
    kidId: KID,
    title: 'Voci',
    subject: 'fr',
    kind: 'exam',
    date: '2026-12-12',
    scope: { topicIds: ['tp-u2'], limit },
  });
  w.materials.files.splice(
    w.materials.files.findIndex((m) => m.id === 'm-72'),
    1,
  );
  const moved = await w.as('kid').send(UpdateGoalCommand, { kidId: KID, goalId: goal.id, date: '2026-12-14' });
  assert.deepEqual(moved.scope.limit, limit);
});
