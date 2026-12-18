import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readAccount, readModels, readUsage } from './antigravityAnswers.ts';

const MODELS_1_6_0 = [
  'Fetching available models...',
  'gemini-4-hydrogen-high\tGemini 4 Hydrogen (High)',
  'gemini-4-hydrogen-low\tGemini 4 Hydrogen (Low)',
  '',
].join('\n');

const USAGE_1_6_0 = JSON.stringify({
  status: 'SUCCESS',
  command: {
    name: 'usage',
    data: {
      groups: [
        {
          name: 'Gemini Models',
          buckets: [
            {
              id: 'gemini-weekly',
              name: 'Weekly Limit Remaining',
              window: 'weekly',
              remaining_fraction: 0.6197744011878967,
              reset_time: '2026-12-22T17:18:11Z',
            },
          ],
        },
      ],
    },
  },
});

test('the models of agy 1.6.0 are read, the other lines are not', () => {
  assert.deepEqual(readModels(MODELS_1_6_0), [
    { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)', hint: '' },
    { id: 'gemini-4-hydrogen-low', label: 'Gemini 4 Hydrogen (Low)', hint: '' },
  ]);
  assert.deepEqual(readModels('rm -rf /\tEvil\nnothing here'), []);
});

test('the quota of agy 1.6.0 is read with its reset', () => {
  assert.deepEqual(readUsage(USAGE_1_6_0), {
    known: true,
    buckets: [{ name: 'Gemini Models', remaining: 0.6197744011878967, resetsAt: '2026-12-22T17:18:11Z' }],
  });
});

test('an unknown quota output is no quota, never a crash', () => {
  const none = { known: false, buckets: [] };
  for (const out of [
    '',
    'Error: Please sign in',
    '{',
    '[]',
    '{"command":null}',
    '{"command":{"data":{"groups":[null]}}}',
  ])
    assert.deepEqual(readUsage(out), none, out);
  const odd = {
    command: { data: { groups: [{ buckets: [{ remaining_fraction: 'a lot' }, { remaining_fraction: 7 }] }] } },
  };
  assert.deepEqual(readUsage(JSON.stringify(odd)).buckets, [{ name: '', remaining: 1 }]);
});

test('the account is read from the status line', () => {
  assert.equal(readAccount('Signed in as eltern@example.com (Google OAuth).'), 'eltern@example.com');
  assert.equal(readAccount('Signed in.'), undefined);
});
