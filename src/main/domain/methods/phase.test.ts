import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PHASE_LABELS, topicPhase } from './phase.ts';

test('a topic is in the overview while anything was never practised, also without items', () => {
  assert.equal(topicPhase({ total: 0, practised: 0, due: 0, dueSecure: 0, secure: 0 }), 'overview');
  assert.equal(topicPhase({ total: 10, practised: 9, due: 2, dueSecure: 0, secure: 3 }), 'overview');
});

test('a topic consolidates once everything was practised, and is maintained once everything is secure', () => {
  assert.equal(topicPhase({ total: 10, practised: 10, due: 4, dueSecure: 0, secure: 9 }), 'consolidate');
  assert.equal(topicPhase({ total: 10, practised: 10, due: 0, dueSecure: 0, secure: 10 }), 'maintain');
});

test('new material puts a maintained topic back into the overview', () => {
  assert.equal(topicPhase({ total: 12, practised: 10, due: 0, dueSecure: 0, secure: 10 }), 'overview');
});

test('every phase has a German name for the kid', () => {
  assert.deepEqual(Object.values(PHASE_LABELS), ['Überblick', 'Festigen', 'Halten']);
});
