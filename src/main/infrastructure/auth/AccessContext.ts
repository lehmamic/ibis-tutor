import type { IAccessContext } from '../../application/abstractions/IAccessContext.ts';
import type { IUpdates } from '../../application/abstractions/IUpdater.ts';
import { ADULT_ID } from '../kids/adultProfile.ts';
import { listKids } from '../persistence/storage.ts';
import { mode } from '../settings/settings.ts';
import * as password from './password.ts';

export function accessContext(updates: IUpdates): IAccessContext {
  return {
    hasPassword: () => password.hasPassword(),
    // Why: kids/default is not a kid; it may be left from a first start that chose adults and then failed.
    isFirstStart: async () =>
      mode() === null && (await listKids()).every((k) => k.id === ADULT_ID) && !(await password.hasPassword()),
    updateReady: () => updates.current()?.view().status.state === 'ready',
  };
}
