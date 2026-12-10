// GetPlan.test.ts – GetPlan and GetToday through the mediator.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import { GetPlanQuery } from './GetPlan.ts';
import { GetTodayQuery } from './GetToday.ts';

const KID = 'kim';

const topic = (id: string, subject = 'fr', extra = {}) => ({
  id,
  subject,
  name: id,
  status: 'active' as const,
  created: TODAY,
  ...extra,
});

test("GetPlan shows active goals with progress and the next steps; GetToday today's open steps", async () => {
  const w = goalMediator({ settings: { dayLimits: { '2026-12-01': 10, '2026-12-14': 20 } } });
  w.topics.topics.push(topic('tp-old', 'fr', { mergedInto: 'tp-1' }), topic('tp-1'));
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g1',
        title: 'P',
        subject: 'fr',
        kind: 'topic',
        topics: ['Familie'],
        topicIds: ['tp-old'],
        status: 'active',
        created: TODAY,
      },
      { id: 'g2', title: 'Alt', subject: 'fr', kind: 'topic', topics: [], status: 'dropped', created: TODAY },
    ],
    plan: [
      {
        id: 's1',
        goalId: 'g1',
        subject: 'fr',
        date: TODAY,
        minutes: 10,
        kind: 'practice',
        title: 'Heute',
        focus: [],
        topicId: 'tp-old',
        status: 'open',
      },
      {
        id: 's2',
        goalId: 'g1',
        subject: 'fr',
        date: '2026-12-01',
        minutes: 10,
        kind: 'practice',
        title: 'Verpasst',
        focus: [],
        status: 'open',
      },
      {
        id: 's3',
        goalId: 'g1',
        subject: 'fr',
        date: '2026-12-02',
        minutes: 10,
        kind: 'practice',
        title: 'Gemacht',
        focus: [],
        status: 'done',
        result: { right: 3, total: 4 },
      },
    ],
  });
  const plan = await w.as('ibis').send(GetPlanQuery, { kidId: KID });
  assert.equal(plan.goals.length, 1);
  const [g] = plan.goals;
  assert.deepEqual(
    [g.topicIds, g.progress, g.lastResults],
    [['tp-1'], { done: 1, total: 3 }, [{ title: 'Gemacht', right: 3, total: 4 }]],
  );
  assert.deepEqual([g.next.map((s) => s.id), g.missed.map((s) => s.id)], [['s1'], ['s2']]);
  assert.deepEqual(plan.dayTimes, { '2026-12-14': 20 });
  assert.deepEqual(plan.today, [
    { id: 's1', date: TODAY, kind: 'practice', title: 'Heute', minutes: 10, focus: [], topicId: 'tp-1' },
  ]);
  assert.deepEqual(await w.as('kid').send(GetTodayQuery, { kidId: KID }), plan.today);
});
