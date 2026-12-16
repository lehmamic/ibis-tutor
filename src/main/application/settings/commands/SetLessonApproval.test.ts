import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetLessonApprovalCommand } from './SetLessonApproval.ts';

test('lessons wait for the parents until they choose to show them directly', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  const view = await w.mediator.send(SetLessonApprovalCommand, { approval: 'direct' });
  assert.equal(w.state.saved.lessonApproval, 'direct');
  assert.equal(view.lessonApproval, 'direct');
});

test('only the parents change it, and only to a known value', async () => {
  const w = appMediator();
  await assert.rejects(w.mediator.send(SetLessonApprovalCommand, { approval: 'direct' }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetLessonApprovalCommand, { approval: 'never' as 'direct' }));
  assert.deepEqual(w.state.saved, {});
});
