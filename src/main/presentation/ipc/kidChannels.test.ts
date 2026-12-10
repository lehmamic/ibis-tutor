import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Mediator } from '../../application/abstractions/Mediator.ts';
import type { Register } from './channels.ts';
import { registerKidChannels } from './kidChannels.ts';

test('a new kid is announced after it is saved, so the log can hide its id', async () => {
  const channels = new Map<string, (...args: unknown[]) => Promise<unknown>>();
  const register: Register = (channel, run) => channels.set(channel, run);
  const mediator = { send: async () => ({ id: 'levin-mxgsiyob' }) } as unknown as Mediator;
  const added: string[] = [];
  registerKidChannels(register, mediator, (kidId) => added.push(kidId));
  const profile = await channels.get('kids:create')!({ nickname: 'Levin' });
  assert.deepEqual(profile, { id: 'levin-mxgsiyob' });
  assert.deepEqual(added, ['levin-mxgsiyob']);
});

test('a refused new kid is not announced', async () => {
  const channels = new Map<string, (...args: unknown[]) => Promise<unknown>>();
  const register: Register = (channel, run) => channels.set(channel, run);
  const mediator = {
    send: async () => {
      throw new Error('parents only');
    },
  } as unknown as Mediator;
  const added: string[] = [];
  registerKidChannels(register, mediator, (kidId) => added.push(kidId));
  await assert.rejects(channels.get('kids:create')!({ nickname: 'Levin' }));
  assert.deepEqual(added, []);
});
