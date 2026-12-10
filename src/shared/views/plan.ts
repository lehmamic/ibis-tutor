import type { PlanStep } from './goals.ts';

export type DaySummary = { date: string; steps: PlanStep[]; minutes: number };

export type TodaySummary = { level: number; rest: number; week: DaySummary[] };
