export type PlanSettings = {
  maxMinutes: number;
  freeDays: number[];
  dayLimits: Record<string, number>;
};

export interface IPlanSettings {
  read(kidId: string): Promise<PlanSettings>;
}
