import assert from 'node:assert/strict';
import { test } from 'node:test';

import { goalMediator, TODAY } from '../../../../../test/fakes/goals.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import type { KidProfile } from '../../../domain/kids/KidProfile.ts';
import { GetPlanViewQueryHandler } from './GetPlanView.ts';

const KID = 'kim';

const step = (id: string, date: string, minutes: number, status = 'open', goalId = 'g-1') => ({
  id,
  ...(goalId ? { goalId } : {}),
  subject: 'fr',
  date,
  minutes,
  kind: 'practice' as const,
  title: id,
  focus: [],
  status: status as 'open',
});

function planView(stars = 0, dayLimits: Record<string, number> = {}) {
  const w = goalMediator({ settings: { dayLimits } });
  const profiles = { read: async () => ({ state: { stars } }) as KidProfile };
  const handler = new GetPlanViewQueryHandler({
    goals: w.goals,
    clock: w.deps.clock,
    planSettings: w.deps.planSettings,
    profiles,
    settings: { weekStart: () => 1 },
  });
  return { w, handler };
}

test('the plan view gives the level from the stars and the minutes of the next seven days', async () => {
  const { w, handler } = planView(820);
  w.goals.seed(KID, {
    plan: [
      step('s-1', TODAY, 10),
      step('s-2', TODAY, 15, 'done'),
      step('s-3', addDays(TODAY, 2), 20, 'skipped'),
      step('s-4', addDays(TODAY, 7), 30),
    ],
  });
  const view = await handler.handle({ kidId: KID });
  assert.deepEqual([view.level, view.rest, view.starsPerLevel], [3, 20, 400]);
  assert.deepEqual(
    view.week.map((d) => d.minutes),
    [25, 0, 0, 0, 0, 0, 0],
  );
  assert.equal(view.week[0].date, TODAY);
});

test('today lists late steps, the open minutes and the next two steps', async () => {
  const { w, handler } = planView();
  w.goals.seed(KID, {
    plan: [
      step('late', addDays(TODAY, -2), 10),
      step('now', TODAY, 15),
      step('ticked', TODAY, 5, 'done'),
      step('later', addDays(TODAY, 3), 20),
      step('soon', addDays(TODAY, 1), 20),
      step('far', addDays(TODAY, 9), 20),
    ],
  });
  const { today, steps } = await handler.handle({ kidId: KID });
  assert.deepEqual(
    [today.late.map((s) => s.id), today.steps.map((s) => s.id), today.openMinutes],
    [['late'], ['now', 'ticked'], 15],
  );
  assert.deepEqual(
    today.next.map((s) => s.id),
    ['soon', 'later'],
  );
  assert.deepEqual(
    steps.filter((s) => s.late).map((s) => s.id),
    ['late'],
  );
});

test('a goal carries its progress without skipped steps, and the calendar its exams, homework and limits', async () => {
  const { w, handler } = planView(0, { [addDays(TODAY, 1)]: 0 });
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'Unité 2',
        subject: 'fr',
        kind: 'exam',
        targetDate: addDays(TODAY, 4),
        scope: { topicIds: [] },
        status: 'active',
        created: TODAY,
      },
    ],
    plan: [
      step('a', TODAY, 10, 'done'),
      step('b', TODAY, 10),
      step('c', TODAY, 10, 'skipped'),
      step('d', TODAY, 5, 'open', ''),
    ],
    appointments: [{ id: 'h-1', type: 'homework', subject: 'fr', title: 'Lesen', date: addDays(TODAY, 2) }],
  });
  const view = await handler.handle({ kidId: KID });
  assert.deepEqual([view.goals[0].progress, view.goals[0].inDays], [{ done: 1, total: 2 }, 4]);
  assert.deepEqual(
    view.freeSteps.map((s) => s.id),
    ['d'],
  );
  assert.equal(view.calendar[0].date, TODAY, 'the week starts on Monday');
  assert.equal(view.calendar.length, 14);
  assert.deepEqual(view.calendar[1].limit, 0);
  assert.deepEqual(
    view.calendar[2].homework.map((a) => a.id),
    ['h-1'],
  );
  assert.deepEqual(view.calendar[4].examGoalIds, ['g-1']);
  assert.deepEqual(
    view.homework.map((a) => a.id),
    ['h-1'],
  );
  assert.deepEqual(view.nextExams.fr, { goalId: 'g-1', title: 'Unité 2', date: addDays(TODAY, 4), inDays: 4 });
});
