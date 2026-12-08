// StorageLockManager.ts – The kid's locks of storage.ts, so old code that still locks by hand and the UnitOfWork
// wait for each other. Content always before plan.
import { locked, planLock, practiceLock } from "../../storage.ts";
import type { ILockManager, LockScope } from "../../application/abstractions/ILockManager.ts";

const ORDER: LockScope[] = ["content", "plan"];
const KEYS: Record<LockScope, (kidId: string) => string> = { content: practiceLock, plan: planLock };

export class StorageLockManager implements ILockManager {
  run<T>(kidId: string, scopes: LockScope[], work: () => Promise<T>): Promise<T> {
    return ORDER.filter((s) => scopes.includes(s))
      .reverse()
      .reduce<() => Promise<T>>((inner, scope) => () => locked(KEYS[scope](kidId), inner), work)();
  }
}
