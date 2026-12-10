import { formatNumber } from '../../domain/records/LearningRecordLog.ts';
import type { LearningRecord } from '../../domain/records/types.ts';

export type ListedRecord = Omit<LearningRecord, 'number' | 'supersededBy'> & { id: string; status: string };

export const listed = ({ number, supersededBy, ...rest }: LearningRecord): ListedRecord => ({
  id: formatNumber(number),
  status: supersededBy === undefined ? 'active' : `superseded by ${formatNumber(supersededBy)}`,
  ...rest,
});
