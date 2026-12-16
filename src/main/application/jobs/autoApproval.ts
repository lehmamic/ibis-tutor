import type { JobKind } from '../../domain/material/MaterialJob.ts';
import type { IAppMode } from '../abstractions/IAppMode.ts';
import type { ISettings } from '../abstractions/ISettings.ts';

export type ApprovalSettings = Pick<ISettings, 'lessonApproval'>;

const NEVER_AUTO = new Set<JobKind>(['worksheet-check', 'source-search']);

// Why only the adult profile for material and finds: they bring knowledge from outside, so a kid's always waits.
// Why the setting for lessons and sheets: they are built only from approved sources, with app blocks and checks.
export function autoApproves(mode: IAppMode, kidId: string, kind: JobKind, settings: ApprovalSettings): boolean {
  if (NEVER_AUTO.has(kind)) return false;
  if (mode.isAdults()) return mode.isAdultProfile(kidId);
  return (kind === 'lesson' || kind === 'reference') && settings.lessonApproval() === 'direct';
}
