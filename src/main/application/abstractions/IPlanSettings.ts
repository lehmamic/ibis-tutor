export type PlanSettings = {
  maxMinutes: number;
  freeDays: number[];
  dayLimits: Record<string, number>;
};

export interface IPlanSettings {
  read(kidId: string): Promise<PlanSettings>;
  // Why only inside a command: writing days.json needs the plan lock.
  saveDays(kidId: string, days: Record<string, number>): Promise<void>;
}
