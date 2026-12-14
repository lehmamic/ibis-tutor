export const STARS_PER_LEVEL = 400;

export const levelFromStars = (stars: number): { level: number; rest: number } => ({
  level: Math.floor((stars || 0) / STARS_PER_LEVEL) + 1,
  rest: (stars || 0) % STARS_PER_LEVEL,
});
