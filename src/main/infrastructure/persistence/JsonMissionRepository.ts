import type { IMissionRepository } from '../../application/abstractions/IMissionRepository.ts';
import { MissionBook } from '../../domain/workspace/MissionBook.ts';
import type { MissionFile } from '../../domain/workspace/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { readKidFile, writeKidFile } from './storage.ts';

export class JsonMissionRepository
  extends OneFileSessions<'missions', MissionFile, MissionBook>
  implements IMissionRepository
{
  constructor() {
    super('missions', MissionBook.restore);
  }

  protected readValue(kidId: string): Promise<MissionFile> {
    return readKidFile(kidId, 'missions.json', {});
  }

  protected writeValue(kidId: string, value: MissionFile): Promise<void> {
    return writeKidFile(kidId, 'missions.json', value);
  }
}
