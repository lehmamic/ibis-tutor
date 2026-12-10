import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import { GetTodayQuery } from './GetToday.ts';

const KID = 'kim';

const step = (id: string, over = {}) => ({
  id,
  goalId: 'g-1',
  subject: 'fr',
  date: TODAY,
  minutes: 10,
  kind: 'practice' as const,
  title: id,
  focus: [],
  status: 'open' as const,
  ...over,
});

test("GetToday lists only today's open steps", async () => {
  const w = goalMediator();
  w.goals.seed(KID, {
    plan: [step('s-today'), step('s-done', { status: 'done' }), step('s-tomorrow', { date: addDays(TODAY, 1) })],
  });
  const today = await w.as('kid').send(GetTodayQuery, { kidId: KID });
  assert.deepEqual(
    today.map((s) => s.id),
    ['s-today'],
  );
});

test('a step of a merged topic shows the topic it was merged into', async () => {
  const w = goalMediator();
  w.topics.topics.push(topic('tp-a', 'fr', { mergedInto: 'tp-b' }), topic('tp-b'));
  w.goals.seed(KID, { plan: [step('s-1', { topicId: 'tp-a' })] });
  const [today] = await w.as('kid').send(GetTodayQuery, { kidId: KID });
  assert.equal(today.topicId, 'tp-b');
});
