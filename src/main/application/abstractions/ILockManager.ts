// ILockManager.ts – One change at a time per kid. "content" (topics, material …) is always taken before "plan"
// (goals, plan, appointments, days); the locks are not re-entrant.
export type LockScope = "content" | "plan";

export interface ILockManager {
  run<T>(kidId: string, scopes: LockScope[], work: () => Promise<T>): Promise<T>;
}
