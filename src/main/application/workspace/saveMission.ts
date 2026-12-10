import type { ConfirmedBy, Mission, MissionParts } from '../../domain/workspace/types.ts';
import type { WorkspaceDeps } from './WorkspaceDeps.ts';

const CONFIRMED: Record<ConfirmedBy, string> = { kid: 'Vom Kind bestätigt.', parents: 'Von den Eltern geändert.' };

const sameParts = (a: MissionParts, b: MissionParts) =>
  JSON.stringify([a.why, a.success, a.notNow, a.frame]) === JSON.stringify([b.why, b.success, b.notNow, b.frame]);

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
  if (before && !sameParts(before, mission))
    (await deps.records.load(kidId)).add(
      {
        subject,
        kind: 'missionChanged',
        title: 'Mission geändert',
        text: `Vorher: ${before.why} Neu: ${mission.why}`,
        evidence: CONFIRMED[by],
      },
      'app',
      deps.clock.now(),
    );
  return mission;
}
