// Why this order: the locks are not re-entrant; every command takes "content" before "plan" and "profile"
// last, so two commands never wait for each other.
export type LockScope = 'content' | 'plan' | 'profile';

export interface ILockManager {
  run<T>(kidId: string, scopes: LockScope[], work: () => Promise<T>): Promise<T>;
}
