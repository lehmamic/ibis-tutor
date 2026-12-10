import type { IDayTimesRepository } from '../../application/abstractions/IDayTimesRepository.ts';
import { type DayMinutes, DayTimes, type DayTimesFiles } from '../../domain/goals/DayTimes.ts';
import { AggregateSessions } from '../persistence/AggregateSessions.ts';
import { readKidFile, writeKidFile } from '../persistence/storage.ts';

export class JsonDayTimesRepository extends AggregateSessions<DayTimesFiles, DayTimes> implements IDayTimesRepository {
  protected readonly fileNames: readonly 'days'[] = ['days'];

  protected async readFiles(kidId: string): Promise<DayTimesFiles> {
    return { days: await readKidFile(kidId, 'days.json', {}) };
  }

  protected writeFile(kidId: string, _name: 'days', content: DayMinutes): Promise<void> {
    return writeKidFile(kidId, 'days.json', content);
  }

  protected restore(kidId: string, files: DayTimesFiles): DayTimes {
    return DayTimes.restore(kidId, files.days);
  }
}
