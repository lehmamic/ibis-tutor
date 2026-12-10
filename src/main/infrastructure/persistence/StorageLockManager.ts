// StorageLockManager.ts – The kid's locks of storage.ts, so old code that still locks by hand and the UnitOfWork
// wait for each other. Content before plan, the profile last.
import type { ILockManager, LockScope } from '../../application/abstractions/ILockManager.ts';
import { locked, planLock, practiceLock, profileLock } from './storage.ts';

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
