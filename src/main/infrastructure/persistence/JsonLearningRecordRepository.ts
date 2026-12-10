import type { ILearningRecordRepository } from '../../application/abstractions/ILearningRecordRepository.ts';
import { LearningRecordLog } from '../../domain/records/LearningRecordLog.ts';
import type { LearningRecord } from '../../domain/records/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { readKidFile, writeKidFile } from './storage.ts';

export class JsonLearningRecordRepository
  extends OneFileSessions<'records', LearningRecord[], LearningRecordLog>
  implements ILearningRecordRepository
{
  constructor() {
    super('records', LearningRecordLog.restore);
  }

  protected readValue(kidId: string): Promise<LearningRecord[]> {
    return readKidFile(kidId, 'records.json', []);
  }

  protected writeValue(kidId: string, value: LearningRecord[]): Promise<void> {
    return writeKidFile(kidId, 'records.json', value);
  }
}
