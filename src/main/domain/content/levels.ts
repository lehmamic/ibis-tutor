export const TASK_LEVELS = { easiest: 1, hardest: 5 } as const;

export const clampLevel = (level: number): number =>
  Math.min(TASK_LEVELS.hardest, Math.max(TASK_LEVELS.easiest, level));
