import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import type { KidProfile } from '../../../domain/kids/KidProfile.ts';
import { GetTodaySummaryQueryHandler } from './GetTodaySummary.ts';

const KID = 'kim';

const step = (id: string, date: string, minutes: number, status = 'open') => ({
  id,
  goalId: 'g-1',
  subject: 'fr',
  date,
  minutes,
  kind: 'practice' as const,
  title: id,
  focus: [],
  status: status as 'open',
});

function summary(stars: number) {
  const w = goalMediator();
  const profiles = { read: async () => ({ state: { stars } }) as KidProfile };
  return { w, handler: new GetTodaySummaryQueryHandler({ goals: w.goals, clock: w.deps.clock, profiles }) };
}

test('the summary gives the level from the stars and the minutes of the next seven days', async () => {
  const { w, handler } = summary(820);
  w.goals.seed(KID, {
    plan: [
      step('s-1', TODAY, 10),
      step('s-2', TODAY, 15, 'done'),
      step('s-3', addDays(TODAY, 2), 20, 'skipped'),
      step('s-4', addDays(TODAY, 7), 30),
    ],
  });
  const today = await handler.handle({ kidId: KID });
  assert.equal(today.level, 3);
  assert.equal(today.rest, 20);
  assert.deepEqual(
    today.week.map((d) => d.minutes),
    [25, 0, 0, 0, 0, 0, 0],
  );
  assert.equal(today.week[0].date, TODAY);
});
