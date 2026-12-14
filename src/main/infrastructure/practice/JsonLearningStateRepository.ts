import type { ILearningStateRepository } from '../../application/abstractions/ILearningStateRepository.ts';
import { type LearningStateFiles, LearningStates } from '../../domain/methods/LearningStates.ts';
import type { ItemStates } from '../../domain/methods/types.ts';
import { AggregateSessions } from '../persistence/AggregateSessions.ts';
import { readKidFile, writeKidFile } from '../persistence/storage.ts';

export class JsonLearningStateRepository
  extends AggregateSessions<LearningStateFiles, LearningStates>
  implements ILearningStateRepository
{
  protected readonly fileNames: readonly 'states'[] = ['states'];

  protected async readFiles(kidId: string): Promise<LearningStateFiles> {
    return { states: await readKidFile(kidId, 'learning.json', {}) };
  }

  protected writeFile(kidId: string, _name: 'states', content: ItemStates): Promise<void> {
    return writeKidFile(kidId, 'learning.json', content);
  }

  protected restore(kidId: string, files: LearningStateFiles): LearningStates {
    return LearningStates.restore(kidId, files.states);
  }
}
