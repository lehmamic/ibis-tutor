import assert from 'node:assert/strict';
import { test } from 'node:test';

import { daysBetween } from '../../../shared/contracts/dates.ts';
import { FlashcardBox } from '../methods/FlashcardBox.ts';
import {
  dayOfLevel,
  GRINDING_COURSE,
  NEW_RULES,
  NORMAL_COURSE,
  OLD_RULES,
  type RewardRules,
  SECURE_ONLY_COURSE,
  simulate,
  type SimulatedPractice,
  starsUntil,
} from './rewardSimulation.ts';

const method = new FlashcardBox(daysBetween);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const FOUR_WEEKS = 28;

const median = (xs: number[]): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const mean = (xs: number[]): number => xs.reduce((n, x) => n + x, 0) / xs.length;
const runs = (rules: RewardRules, course = NORMAL_COURSE) => SEEDS.map((seed) => simulate(course, rules, method, seed));
const daysFor = (logs: SimulatedPractice[][], level: number) => logs.map((log) => dayOfLevel(log, level) ?? Infinity);
const stepDays = (logs: SimulatedPractice[][], level: number) =>
  median(logs.map((log) => (dayOfLevel(log, level + 1) ?? Infinity) - (dayOfLevel(log, level) ?? Infinity)));
const NEW = runs(NEW_RULES);
const ratio = (course: typeof NORMAL_COURSE) => {
  const normal = NEW;
  const other = runs(NEW_RULES, { ...course, weeks: FOUR_WEEKS / 7 });
  return mean(other.map((log, i) => starsUntil(log, FOUR_WEEKS) / starsUntil(normal[i], FOUR_WEEKS)));
};

test('the same course and seed give the same numbers', () => {
  assert.deepEqual(simulate(NORMAL_COURSE, NEW_RULES, method, 3), simulate(NORMAL_COURSE, NEW_RULES, method, 3));
});

test('baseline: the old rules give a level about every three practices', () => {
  const logs = runs(OLD_RULES);
  const practicesPerLevel = median(logs.map((log) => log.length / (log.at(-1)!.level - 1)));
  assert.ok(practicesPerLevel >= 2 && practicesPerLevel <= 4, `old rules: ${practicesPerLevel} practices per level`);
});

test('4 practices a week reach level 2 after about one week', () => {
  const day = median(daysFor(NEW, 2));
  assert.ok(day >= 4 && day <= 10, `level 2 on day ${day}`);
});

test('levels 2 to 4 each take 5 to 10 days', () => {
  const logs = NEW;
  for (const level of [2, 3]) {
    const days = stepDays(logs, level);
    assert.ok(days >= 5 && days <= 10, `level ${level} to ${level + 1}: ${days} days`);
  }
});

test('level 10 takes at least two weeks of its own', () => {
  const days = stepDays(NEW, 9);
  assert.ok(days >= 14, `level 9 to 10: ${days} days`);
});

test('practising only secure items gives at most a third of the stars', () => {
  const share = ratio(SECURE_ONLY_COURSE);
  assert.ok(share <= 1 / 3, `secure only: ${share.toFixed(2)} of the normal stars`);
});

test('grinding known items three times as often gives less than twice the stars', () => {
  const share = ratio(GRINDING_COURSE);
  assert.ok(share < 2, `grinding: ${share.toFixed(2)} of the normal stars`);
});

test('no simulated practice reaches the cap of a session', () => {
  const most = Math.max(...NEW.flatMap((log) => log.map((p) => p.stars)));
  assert.ok(most < 400, `most stars in one practice: ${most}`);
});
