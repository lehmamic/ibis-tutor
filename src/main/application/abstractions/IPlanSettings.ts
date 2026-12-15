import type { PracticeAmounts } from '../../domain/practice/amounts.ts';

export type PlanSettings = {
  maxMinutes: number;
  freeDays: number[];
  dayLimits: Record<string, number>;
  amounts: PracticeAmounts;
};

export interface IPlanSettings {
  read(kidId: string): Promise<PlanSettings>;
}
