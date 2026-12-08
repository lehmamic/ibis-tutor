// IPlanSettings.ts – What the plan rules need from outside the plan: the parents' limits and the kid's time per day.
export type PlanSettings = {
  maxMinutes: number;
  freeDays: number[];
  dayLimits: Record<string, number>;
};

export interface IPlanSettings {
  read(kidId: string): Promise<PlanSettings>;
}
