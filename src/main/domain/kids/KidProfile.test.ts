import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DAY_MINUTES, KID_AGE, NEW_KID } from '../../../shared/contracts/kids.ts';
import {
  DEFAULT_AGE,
  DEFAULT_FREE_DAYS,
  DEFAULT_MINUTES,
  kidIdPrefix,
  KidProfile,
  MAX_AGE,
  MAX_DAY_MINUTES,
  MIN_AGE,
  MIN_DAY_MINUTES,
} from './KidProfile.ts';
import type { Profile } from './types.ts';

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'kim',
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '5',
  about: '',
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

test('a new kid starts with the defaults, no stars and no badges, and its minutes stay in range', () => {
  const kid = KidProfile.create({ id: 'lea-1', created: '2026-12-07T10:00:00.000Z', nickname: 'Lea', avatar: '🦊' });
  assert.deepEqual(kid.state, {
    id: 'lea-1',
    nickname: 'Lea',
    avatar: '🦊',
    age: DEFAULT_AGE,
    grade: '',
    about: '',
    maxMinutes: DEFAULT_MINUTES,
    freeDays: DEFAULT_FREE_DAYS,
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-12-07T10:00:00.000Z',
  });
  const busy = KidProfile.create({
    id: 'x',
    created: '',
    nickname: '',
    avatar: '',
    age: 30,
    maxMinutes: 500,
    freeDays: [],
  });
  assert.deepEqual([busy.state.age, busy.state.maxMinutes, busy.state.freeDays], [30, 120, []]);
});

test('a new kid follows the same age rule as a change: an invalid age gives the default', () => {
  const withAge = (age: unknown) =>
    KidProfile.create({ id: 'x', created: '', nickname: 'X', avatar: '', age }).state.age;
  assert.deepEqual([withAge(-3), withAge(2.5), withAge(200), withAge('9')], [DEFAULT_AGE, DEFAULT_AGE, DEFAULT_AGE, 9]);
});

test('the id of a kid starts with its nickname in plain letters, cut short, or with kid', () => {
  assert.equal(kidIdPrefix('Lea Müller'), 'lea-mu-ller');
  assert.equal(kidIdPrefix('!!'), 'kid');
  assert.equal(kidIdPrefix('éaéaéaéaéaéaéaéaéaéa').length <= 20, true);
});

test('the window offers the same age and minute limits and defaults the profile keeps', () => {
  assert.deepEqual(KID_AGE, { min: MIN_AGE, max: MAX_AGE });
  assert.deepEqual(DAY_MINUTES, { min: MIN_DAY_MINUTES, max: MAX_DAY_MINUTES });
  assert.deepEqual(NEW_KID, { age: DEFAULT_AGE, maxMinutes: DEFAULT_MINUTES });
});

test('the plan defaults are those of a new profile, a profile keeps its own', () => {
  assert.deepEqual(KidProfile.planDefaults(null), { maxMinutes: DEFAULT_MINUTES, freeDays: DEFAULT_FREE_DAYS });
  const own = KidProfile.of('kim', profile({ maxMinutes: 50, freeDays: [] }));
  assert.deepEqual(KidProfile.planDefaults(own), { maxMinutes: 50, freeDays: [] });
});

test('an adult profile has no nickname and no free days', () => {
  const adult = KidProfile.createAdult({ id: 'default', created: '2026-01-01', avatar: '🦉' });
  assert.equal(adult.state.nickname, '');
  assert.deepEqual(adult.state.freeDays, []);
  assert.ok(adult.state.age > DEFAULT_AGE);
});
