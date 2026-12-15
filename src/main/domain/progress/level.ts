export const FIRST_LEVEL_STARS = 180;
export const LEVEL_STEP_STARS = 80;
export const OLD_STARS_PER_LEVEL = 400;
export const MAX_COUNTED_STARS = 1e12;

export type Level = { level: number; rest: number; next: number };
export type LevelFloor = { level: number; stars: number };

export const starsForLevel = (level: number): number => FIRST_LEVEL_STARS + LEVEL_STEP_STARS * (level - 1);

const whole = (n: unknown): number => Math.min(MAX_COUNTED_STARS, Math.max(0, Math.floor(Number(n) || 0)));

const starsForLevels = (from: number, count: number): number =>
  count * starsForLevel(from) + (LEVEL_STEP_STARS * count * (count - 1)) / 2;

function levelsWithin(stars: number, from: number): number {
  const half = LEVEL_STEP_STARS / 2;
  const b = starsForLevel(from) - half;
  let count = Math.max(0, Math.floor((-b + Math.sqrt(b * b + 4 * half * stars)) / (2 * half)));
  while (count > 0 && starsForLevels(from, count) > stars) count--;
  while (starsForLevels(from, count + 1) <= stars) count++;
  return count;
}

function climb(from: number, stars: number): Level {
  const count = levelsWithin(stars, from);
  const level = from + count;
  return { level, rest: stars - starsForLevels(from, count), next: starsForLevel(level) };
}

const higher = (a: Level, b: Level): Level => (a.level > b.level || (a.level === b.level && a.rest >= b.rest) ? a : b);

export function levelFromStars(stars: number, floor?: LevelFloor): Level {
  const all = whole(stars);
  const plain = climb(1, all);
  const lowest = Math.floor(Number(floor?.level) || 0);
  if (!floor || lowest <= 1) return plain;
  const fromFloor = climb(lowest, Math.max(0, all - Math.min(all, whole(floor.stars))));
  return higher(fromFloor, plain);
}

export type LevelFields = { stars: number; levelFloor?: number; levelFloorStars?: number };

export function levelOfProfile({ stars, levelFloor, levelFloorStars }: LevelFields): Level {
  if (levelFloor === undefined) return levelFromStars(stars);
  const floorStars = Number.isFinite(levelFloorStars)
    ? Number(levelFloorStars)
    : OLD_STARS_PER_LEVEL * (Math.floor(Number(levelFloor) || 1) - 1);
  return levelFromStars(stars, { level: levelFloor, stars: floorStars });
}

export const oldLevelFromStars = (stars: number): number => Math.floor(whole(stars) / OLD_STARS_PER_LEVEL) + 1;
