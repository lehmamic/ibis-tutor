import { SECURE_BOX } from '../methods/FlashcardBox.ts';
import type { TopicItems } from '../methods/itemGroups.ts';
import type { LearningMethod } from '../methods/LearningMethod.ts';
import { LearningStates } from '../methods/LearningStates.ts';
import type { LearningItem, LearningProgress } from '../methods/types.ts';
import { levelFromStars, oldLevelFromStars } from './level.ts';
import { rewardOf } from './rewards.ts';

export type Course = {
  weeks: number;
  practicesPerWeek: number;
  tasks: number;
  firstTry: number;
  knownTry: number;
  secondTry: number;
  startItems: number;
  newItemsPerWeek: number;
  topicSize: number;
  plannedShare: number;
  onlySecure?: boolean;
};

export type PracticeFacts = { firstTry: number; secondTry: number; progress: LearningProgress; stepDone: boolean };

export type RewardRules = {
  name: string;
  stars: (facts: PracticeFacts) => number;
  level: (stars: number) => number;
};

export type SimulatedPractice = { day: number; stars: number; total: number; level: number };

const OLD_FIRST_TRY = 15;
const OLD_SECOND_TRY = 8;
const OLD_MAX_SESSION_STARS = 500;
const DAYS_PER_WEEK = 7;
const START = Date.UTC(2027, 0, 4);
const DAY_MS = 86_400_000;

export const OLD_RULES: RewardRules = {
  name: 'old',
  stars: ({ firstTry, secondTry }) =>
    Math.min(OLD_MAX_SESSION_STARS, firstTry * OLD_FIRST_TRY + secondTry * OLD_SECOND_TRY),
  level: oldLevelFromStars,
};

export const NEW_RULES: RewardRules = {
  name: 'new',
  stars: ({ firstTry, secondTry, progress, stepDone }) =>
    rewardOf({
      firstTry,
      secondTry,
      progress,
      securedTopics: progress.securedTopicIds.length,
      stepsDone: stepDone ? 1 : 0,
    }).total,
  level: (stars) => levelFromStars(stars).level,
};

export const NORMAL_COURSE: Course = {
  weeks: 26,
  practicesPerWeek: 4,
  tasks: 10,
  firstTry: 0.7,
  knownTry: 0.95,
  secondTry: 0.5,
  startItems: 20,
  newItemsPerWeek: 10,
  topicSize: 10,
  plannedShare: 0.5,
};

export const SECURE_ONLY_COURSE: Course = { ...NORMAL_COURSE, plannedShare: 0, onlySecure: true };

export const GRINDING_COURSE: Course = { ...SECURE_ONLY_COURSE, practicesPerWeek: 12 };

export const EAGER_COURSE: Course = { ...NORMAL_COURSE, practicesPerWeek: 12, plannedShare: 0 };

export const dateOf = (day: number): string => new Date(START + day * DAY_MS).toISOString().slice(0, 10);

export const practiceDays = (perWeek: number, weeks: number): number[] =>
  Array.from({ length: weeks * perWeek }, (_, i) => {
    const week = Math.floor(i / perWeek);
    return week * DAYS_PER_WEEK + Math.floor(((i % perWeek) * DAYS_PER_WEEK) / perWeek);
  });

// Why a seeded generator: the same course must give the same numbers in every test run.
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const rightRate = ({ firstTry, knownTry }: Course, box = 1): number =>
  firstTry + ((knownTry - firstTry) * (box - 1)) / (SECURE_BOX - 1);

function itemsUntil(course: Course, week: number): LearningItem[] {
  const count = course.startItems + course.newItemsPerWeek * week;
  return Array.from({ length: count }, (_, i) => ({
    id: `i-${i}`,
    kind: 'word',
    level: 1,
    topicId: `tp-${Math.floor(i / course.topicSize)}`,
  }));
}

function groups(items: readonly LearningItem[], method: LearningMethod): TopicItems[] {
  const byTopic = new Map<string, LearningItem[]>();
  for (const item of items) byTopic.set(item.topicId!, [...(byTopic.get(item.topicId!) ?? []), item]);
  return [...byTopic].map(([id, own]) => ({
    topic: { id, subject: 'sim', name: id, status: 'active', created: dateOf(0) },
    method,
    items: own,
  }));
}

export function simulate(course: Course, rules: RewardRules, method: LearningMethod, seed = 1): SimulatedPractice[] {
  const random = seeded(seed);
  const secure = Object.fromEntries(
    itemsUntil(course, course.weeks).map((i) => [i.id, { box: SECURE_BOX, streak: 0, last: dateOf(-30) }]),
  );
  const learning = LearningStates.restore('sim', course.onlySecure ? secure : {});
  const log: SimulatedPractice[] = [];
  let total = 0;
  practiceDays(course.practicesPerWeek, course.weeks).forEach((day, n) => {
    const today = dateOf(day);
    const items = itemsUntil(course, course.onlySecure ? course.weeks : Math.floor(day / DAYS_PER_WEEK));
    const picks = method.next(items, learning.states, { today, count: course.tasks });
    let firstTry = 0;
    let secondTry = 0;
    const answers = picks.map(({ id }) => {
      const first = random() < rightRate(course, learning.states[id]?.box);
      if (first) firstTry++;
      else if (random() < course.secondTry) secondTry++;
      return { itemId: id, correct: first };
    });
    const progress = learning.record({ answers, topics: groups(items, method), today, session: `sim-${n}` });
    learning.takeEvents();
    const stepDone = random() < course.plannedShare;
    const stars = rules.stars({ firstTry, secondTry, progress, stepDone });
    total += stars;
    log.push({ day, stars, total, level: rules.level(total) });
  });
  return log;
}

export const dayOfLevel = (log: readonly SimulatedPractice[], level: number): number | undefined =>
  log.find((p) => p.level >= level)?.day;

export const starsUntil = (log: readonly SimulatedPractice[], day: number): number =>
  log.filter((p) => p.day < day).reduce((n, p) => n + p.stars, 0);
