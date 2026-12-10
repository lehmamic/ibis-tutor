import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, goalDeps, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { DayTimes } from '../../../domain/goals/DayTimes.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { SetDayTimesCommand, SetDayTimesCommandHandler } from './SetDayTimes.ts';

const KID = 'kim';

function world(settings = {}) {
  const w = goalDeps({ settings });
  const mediator = createMediator(
    [register(SetDayTimesCommand, new SetDayTimesCommandHandler(w.deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [w.topics, w.goals, w.days],
      events: new RecordingEventLog(),
    }),
  );
  return { ...w, mediator };
}

test('day times are rounded and capped at the daily maximum, then saved', async () => {
  const w = world();
  const saved = await w.mediator.send(SetDayTimesCommand, {
    kidId: KID,
    days: { '2026-12-08': 90, '2026-12-09': 12.6, '2026-12-10': -5 },
  });
  assert.deepEqual(saved, { '2026-12-08': 40, '2026-12-09': 13, '2026-12-10': 0 });
  assert.deepEqual(w.settings.dayLimits, saved);
});

test('past days and broken dates are dropped, other saved days stay', async () => {
  const w = world({ dayLimits: { '2026-12-01': 10, '2026-12-14': 20 } });
  const saved = await w.mediator.send(SetDayTimesCommand, {
    kidId: KID,
    days: { '2026-12-02': 15, nonsense: 15, '2026-12-08': 'abc' },
  });
  assert.deepEqual(saved, { '2026-12-14': 20 });
});

test('day times of a command that fails after setting them are not saved', async () => {
  const w = world({ dayLimits: { '2026-12-14': 20 } });
  const set = DayTimes.prototype.set;
  DayTimes.prototype.set = function (...args) {
    set.apply(this, args);
    throw new Error('disk full');
  };
  try {
    await assert.rejects(w.mediator.send(SetDayTimesCommand, { kidId: KID, days: { '2026-12-08': 30 } }), /disk full/);
  } finally {
    DayTimes.prototype.set = set;
  }
  assert.deepEqual(w.settings.dayLimits, { '2026-12-14': 20 });
});
