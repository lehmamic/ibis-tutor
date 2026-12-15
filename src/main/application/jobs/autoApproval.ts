import type { JobKind } from '../../domain/material/MaterialJob.ts';
import type { IAppMode } from '../abstractions/IAppMode.ts';

export function autoApproves(mode: IAppMode, kidId: string, kind: JobKind): boolean {
  // Why only the adult profile: a kid's material must still wait for the parents.
  return kind !== 'worksheet-check' && kind !== 'source-search' && mode.isAdults() && mode.isAdultProfile(kidId);
}
