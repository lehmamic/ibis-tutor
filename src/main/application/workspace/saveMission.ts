import { EXTRA_LENGTH } from '../../domain/records/LearningRecordLog.ts';
import type { ConfirmedBy, Mission, MissionParts } from '../../domain/workspace/types.ts';
import type { WorkspaceDeps } from './WorkspaceDeps.ts';

const CONFIRMED: Record<ConfirmedBy, string> = { kid: 'Vom Kind bestätigt.', parents: 'Von den Eltern geändert.' };

const LIST_PARTS = { success: 'Erfolg geändert.', notNow: 'Nicht jetzt geändert.', frame: 'Rahmen geändert.' } as const;

const sameList = (a: readonly string[], b: readonly string[]) => JSON.stringify(a) === JSON.stringify(b);

function changedLists(before: MissionParts, after: MissionParts): string[] {
  return (Object.keys(LIST_PARTS) as (keyof typeof LIST_PARTS)[])
    .filter((part) => !sameList(before[part], after[part]))
    .map((part) => LIST_PARTS[part]);
}

function changeRecord(before: MissionParts, after: MissionParts, by: ConfirmedBy) {
  const lists = changedLists(before, after);
  const whyChanged = before.why !== after.why;
  if (!whyChanged && !lists.length) return undefined;
  const known = [CONFIRMED[by], ...(whyChanged ? lists : [])].join(' ');
  const oldWhy = whyChanged ? ` Vorher: ${before.why}`.slice(0, Math.max(0, EXTRA_LENGTH - known.length)) : '';
  return {
    text: whyChanged ? after.why : lists.join(' '),
    evidence: known + oldWhy,
  };
}

export async function saveMission(
  deps: Pick<WorkspaceDeps, 'missions' | 'records' | 'clock'>,
  kidId: string,
  subject: string,
  parts: MissionParts,
  by: ConfirmedBy,
): Promise<Mission> {
  const book = await deps.missions.load(kidId);
  const before = book.confirm(subject, parts, by, deps.clock.today());
  const mission = book.forSubject(subject)!;
  const change = before && changeRecord(before, mission, by);
  if (change)
    (await deps.records.load(kidId)).add(
      { subject, kind: 'missionChanged', title: 'Mission geändert', ...change },
      'app',
      deps.clock.now(),
    );
  return mission;
}
