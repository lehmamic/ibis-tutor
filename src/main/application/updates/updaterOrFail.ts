import { KidError } from '../../domain/KidError.ts';
import type { IUpdater, IUpdates } from '../abstractions/IUpdater.ts';

export function updater(updates: IUpdates): IUpdater {
  const current = updates.current();
  if (!current) throw new KidError('Updates sind gerade nicht möglich.');
  return current;
}
