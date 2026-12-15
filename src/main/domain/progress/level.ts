export const FIRST_LEVEL_STARS = 180;
export const LEVEL_STEP_STARS = 80;
export const OLD_STARS_PER_LEVEL = 400;

export type Level = { level: number; rest: number; next: number };

export const starsForLevel = (level: number): number => FIRST_LEVEL_STARS + LEVEL_STEP_STARS * (level - 1);

const whole = (n: unknown): number => Math.max(0, Math.floor(Number(n) || 0));

export function levelFromStars(stars: number, floor?: number): Level {
  let level = 1;
  let rest = whole(stars);
  while (rest >= starsForLevel(level)) {
    rest -= starsForLevel(level);
    level++;
  }
  const lowest = whole(floor);
  if (lowest > level) return { level: lowest, rest: 0, next: starsForLevel(lowest) };
  return { level, rest, next: starsForLevel(level) };
}

export const oldLevelFromStars = (stars: number): number => Math.floor(whole(stars) / OLD_STARS_PER_LEVEL) + 1;
