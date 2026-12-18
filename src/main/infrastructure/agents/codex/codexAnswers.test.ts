import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readAccount, readModels, readUsage } from './codexAnswers.ts';

test('the models come without hidden and broken ones, the default first', () => {
  const answer = {
    data: [
      { model: 'gpt-a', displayName: 'GPT A', hidden: false },
      { model: 'gpt-b', displayName: '', hidden: false, isDefault: true },
      { model: 'gpt-c', displayName: 'GPT C', hidden: true },
      { model: 'not a name; rm', displayName: 'X' },
      null,
    ],
  };
  assert.deepEqual(readModels(answer), [
    { id: 'gpt-b', label: 'gpt-b', hint: '' },
    { id: 'gpt-a', label: 'GPT A', hint: '' },
  ]);
  assert.deepEqual(readModels({}), []);
});

test('the account is the address, or the words for an API key', () => {
  assert.equal(readAccount({ account: { type: 'chatgpt', email: 'eltern@example.com' } }), 'eltern@example.com');
  assert.equal(readAccount({ account: { type: 'apiKey' } }), 'API-Schlüssel');
  assert.equal(readAccount({ account: null }), undefined);
});

test('the quota has one entry per window, with its length and its reset', () => {
  const codex = {
    limitName: null,
    primary: { usedPercent: 38, windowDurationMins: 300, resetsAt: 1_893_488_400 },
    secondary: { usedPercent: 120, windowDurationMins: 10_080, resetsAt: null },
  };
  const buckets = [
    { name: '5 h', remaining: 0.62, resetsAt: new Date(1_893_488_400_000).toISOString() },
    { name: '7 d', remaining: 0 },
  ];
  assert.deepEqual(readUsage({ rateLimits: codex }), { known: true, buckets });
  assert.deepEqual(readUsage({ rateLimits: {}, rateLimitsByLimitId: { codex } }), { known: true, buckets });
  assert.deepEqual(readUsage({}), { known: false, buckets: [] });
});
