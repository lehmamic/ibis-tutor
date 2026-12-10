// KidProfile.test.ts – A profile change: the events it raises and the values it keeps.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KidProfile } from './KidProfile.ts';
import type { Profile } from './types.ts';

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'kim',
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '5',
  goal: '',
  maxMinutes: 30,
  freeDays: [],
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  created: '2026-12-01',
  ...over,
});

test('a profile change raises one ProfileChanged with only the fields that changed', () => {
  const p = KidProfile.of('kim', profile());
  p.change({ nickname: 'Kimi', grade: '5', maxMinutes: 45, avatar: '🐢', freeDays: [0, 3, 9, 1.5] });
  assert.deepEqual(p.takeEvents(), [{ type: 'ProfileChanged', nickname: 'Kimi', maxMinutes: 45 }]);
  assert.equal(p.state.avatar, '🐢');
  assert.deepEqual(p.state.freeDays, [0, 3], 'only whole days 0 to 6');
});

test('a profile change that changes nothing Ibis plans with raises nothing', () => {
  const p = KidProfile.of('kim', profile());
  p.change({ nickname: 'Kim', avatar: '🦊', freeDays: [6] });
  assert.deepEqual(p.takeEvents(), []);
});

test('invalid ages and daily minutes keep the old value, valid minutes are clamped', () => {
  const p = KidProfile.of('kim', profile());
  p.change({ age: 3, maxMinutes: 'abc' });
  p.change({ age: 7.5, maxMinutes: 0 });
  p.change({ maxMinutes: null });
  assert.equal(p.state.age, 11);
  assert.equal(p.state.maxMinutes, 30);
  assert.deepEqual(p.takeEvents(), []);
  p.change({ maxMinutes: '500' });
  assert.equal(p.state.maxMinutes, 120);
});

test('an empty name keeps the old one, except where an empty name is allowed', () => {
  const p = KidProfile.of('kim', profile());
  p.change({ nickname: '' });
  assert.equal(p.state.nickname, 'Kim');
  p.change({ nickname: '' }, { allowEmptyNickname: true });
  assert.equal(p.state.nickname, '');
  assert.deepEqual(p.takeEvents(), [{ type: 'ProfileChanged', nickname: '' }]);
});
