import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeCodex, openCodex } from '../../../../../test/fakes/fakeCodex.ts';
import { queryCodex } from './codexQuery.ts';

const unixOnly = { skip: process.platform === 'win32' };

test('a question starts Codex, gets its answer and no thread', unixOnly, async () => {
  const fake = fakeCodex({ answers: { 'account/read': { account: { type: 'apiKey' } } } });
  const answer = await queryCodex(fake.program.command, fake.loginHome, 'account/read', openCodex);
  assert.deepEqual(answer, { account: { type: 'apiKey' } });
  assert.deepEqual(
    fake.received().flatMap((m) => m.method ?? []),
    ['initialize', 'initialized', 'account/read'],
  );
});

test('a program that is gone is an error', async () => {
  await assert.rejects(queryCodex('/no/such/codex', '/nowhere', 'account/read'), /No Codex program/);
});
