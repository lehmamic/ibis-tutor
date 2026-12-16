import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KidError } from '../../domain/KidError.ts';
import { DEFAULT_FREE_DAYS, DEFAULT_MINUTES, KidProfile } from '../../domain/kids/KidProfile.ts';
import { PlanSettingsReader } from './PlanSettingsReader.ts';

const days = { read: async () => ({ days: { '2026-12-20': 15 } }) };
const settings = { amounts: () => ({}) };
const kim = KidProfile.create({
  id: 'kim',
  created: '2026-01-01',
  nickname: 'Kim',
  avatar: '🦉',
  maxMinutes: 45,
  freeDays: [0],
});

test('the plan settings come from the profile and the day times', async () => {
  const reader = new PlanSettingsReader(days as never, { read: async () => kim }, settings as never);
  const read = await reader.read('kim');
  assert.equal(read.maxMinutes, 45);
  assert.deepEqual(read.freeDays, [0]);
  assert.deepEqual(read.dayLimits, { '2026-12-20': 15 });
});

test('a kid without a readable profile gets the defaults of a new profile', async () => {
  const missing = { read: async () => Promise.reject(new KidError('gone')) };
  const read = await new PlanSettingsReader(days as never, missing, settings as never).read('kim');
  assert.equal(read.maxMinutes, DEFAULT_MINUTES);
  assert.deepEqual(read.freeDays, DEFAULT_FREE_DAYS);
});
