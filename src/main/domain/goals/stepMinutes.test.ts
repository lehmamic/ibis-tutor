import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clampStepMinutes, DEFAULT_STEP_MINUTES, STEP_MINUTES } from './stepMinutes.ts';

test('clampStepMinutes keeps a step between the bounds and defaults a missing length', () => {
  assert.equal(clampStepMinutes(20), 20);
  assert.equal(clampStepMinutes(1), STEP_MINUTES.min);
  assert.equal(clampStepMinutes(500), STEP_MINUTES.max);
  assert.equal(clampStepMinutes(undefined), DEFAULT_STEP_MINUTES);
  assert.equal(clampStepMinutes('x'), DEFAULT_STEP_MINUTES);
  assert.equal(clampStepMinutes(12.6), 13, 'a step has whole minutes');
});
