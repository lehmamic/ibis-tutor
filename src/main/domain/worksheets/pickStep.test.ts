import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { PlanStepProps } from '../goals/types.ts';
import { pickStep, type StepCandidate } from './pickStep.ts';

test('a free sheet does the open step with the narrowest scope that holds all its tasks, then the earliest', () => {
  const step = (id: string, over: Partial<PlanStepProps> = {}): PlanStepProps => ({
    id,
    goalId: 'g-1',
    subject: 'fr',
    date: '2026-12-10',
    minutes: 15,
    kind: 'practice',
    title: id,
    focus: [],
    status: 'open',
    ...over,
  });
  const c = (s: PlanStepProps, scope: string[], holdsAll = true, oneTopicSheet = true): StepCandidate => ({
    step: s,
    scope,
    holdsAll,
    oneTopicSheet,
  });
  const sheet = { id: 'ws-1', subject: 'fr', test: false };
  const narrow = step('narrow', { date: '2026-12-20' }),
    wide = step('wide', { date: '2026-12-01' }),
    early = step('early', { date: '2026-12-05' });
  assert.equal(pickStep(sheet, [c(wide, ['a', 'b']), c(narrow, ['a']), c(early, ['a'])], new Set())?.id, 'early');
  assert.equal(
    pickStep(sheet, [c(wide, ['a', 'b']), c(narrow, ['a'])], new Set(['narrow']))?.id,
    'wide',
    'a step with its own sheet is taken',
  );
  assert.equal(pickStep(sheet, [c(narrow, ['a'], false)], new Set()), undefined, 'a task outside the scope: no step');
  assert.equal(
    pickStep({ ...sheet, test: true }, [c(narrow, ['a']), c(step('test', { kind: 'practiceTest' }), ['a'])], new Set())
      ?.id,
    'test',
  );
  assert.equal(
    pickStep(sheet, [c(step('all'), [])], new Set()),
    undefined,
    'a one-topic sheet from a topic page does not do a whole-subject step',
  );
  assert.equal(pickStep({ ...sheet, goalId: 'g-1' }, [c(step('all'), [])], new Set())?.id, 'all');
  assert.equal(
    pickStep(sheet, [c(step('done', { status: 'done' }), ['a']), c(step('ma', { subject: 'ma' }), ['a'])], new Set()),
    undefined,
  );
});

test('a returned sheet never ticks a final pass, which runs over the whole scope with Ibis', () => {
  const finalPass: PlanStepProps = {
    id: 'fp',
    goalId: 'g-1',
    subject: 'fr',
    date: '2026-12-10',
    minutes: 30,
    kind: 'finalPass',
    title: 'Schlussdurchgang',
    focus: [],
    status: 'open',
  };
  const candidate = { step: finalPass, scope: [], holdsAll: true, oneTopicSheet: true };
  assert.equal(pickStep({ id: 'ws-1', subject: 'fr', goalId: 'g-1', test: false }, [candidate], new Set()), undefined);
});
