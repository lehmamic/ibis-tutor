import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../SettingsDeps.ts';
import { SetThemeCommand, SetThemeCommandHandler } from './SetTheme.ts';

function setup() {
  const actor = new FakeActor();
  const saved: Record<string, unknown>[] = [];
  const applied: string[] = [];
  const location = { missing: false, moving: false, fixed: false, home: '/data', chosenLock: () => null };
  const deps = {
    location,
    settings: {
      save: async (change: Record<string, unknown>) => {
        saved.push(change);
        return change;
      },
      isAdults: () => false,
      mode: () => 'kids',
      model: () => 'sonnet',
      modelFixed: false,
      theme: () => 'dark',
      weekStart: () => 1,
      sourceSearch: () => true,
      lessonApproval: () => 'review',
      amounts: () => ({}),
    },
    password: { hasPassword: async () => true },
    access: { isFirstStart: async () => false },
    app: { applyTheme: (theme: string) => applied.push(theme), version: () => '1.0.0' },
  } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(SetThemeCommand, new SetThemeCommandHandler(deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor,
      folder: location,
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  return { mediator, actor, saved, applied };
}

test('the theme is saved and applied to the window', async () => {
  const w = setup();
  w.actor.parentsOpen = true;
  const view = await w.mediator.send(SetThemeCommand, { theme: 'dark' });
  assert.deepEqual(w.saved, [{ theme: 'dark' }]);
  assert.deepEqual(w.applied, ['dark']);
  assert.equal(view.theme, 'dark');
});

test('an unknown theme is refused and only the parents change it', async () => {
  const w = setup();
  await assert.rejects(w.mediator.send(SetThemeCommand, { theme: 'dark' }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetThemeCommand, { theme: 'pink' as 'dark' }));
  assert.deepEqual(w.saved, []);
});
