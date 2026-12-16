import { EXTRA_LENGTH } from '../../../domain/records/LearningRecordLog.ts';
import type { MissionConfirmed } from '../../../domain/workspace/events.ts';
import type { ConfirmedBy, MissionParts } from '../../../domain/workspace/types.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { ILearningRecordRepository } from '../../abstractions/ILearningRecordRepository.ts';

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

export class RecordFollowsMissionChange implements IDomainEventHandler<MissionConfirmed> {
  readonly type = 'MissionConfirmed';
  private readonly records: ILearningRecordRepository;

  constructor(records: ILearningRecordRepository) {
    this.records = records;
  }

  async handle(kidId: string, { subject, before, after, by, at }: MissionConfirmed): Promise<void> {
    const change = before && changeRecord(before, after, by);
    if (!change) return;
    (await this.records.load(kidId)).add(
      { subject, kind: 'missionChanged', title: 'Mission geändert', ...change },
      'app',
      at,
    );
  }
}
