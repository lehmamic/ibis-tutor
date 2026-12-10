import type { ILockManager, LockScope } from '../../application/abstractions/ILockManager.ts';
import { locked, planLock, practiceLock, profileLock } from './storage.ts';

// Why storage.ts locks in a fixed order: old code that still locks by hand and the unit of work wait for each
// other, and taking them always content, plan, profile avoids a deadlock.
const ORDER: LockScope[] = ['content', 'plan', 'profile'];
const KEYS: Record<LockScope, (kidId: string) => string> = {
  content: practiceLock,
  plan: planLock,
  profile: profileLock,
};

export class StorageLockManager implements ILockManager {
  run<T>(kidId: string, scopes: LockScope[], work: () => Promise<T>): Promise<T> {
    return ORDER.filter((s) => scopes.includes(s))
      .reverse()
      .reduce<() => Promise<T>>((inner, scope) => () => locked(KEYS[scope](kidId), inner), work)();
  }
}
