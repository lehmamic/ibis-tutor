import type { ISelfRatingRepository } from '../../application/abstractions/ISelfRatingRepository.ts';
import { SelfRatings } from '../../domain/topics/SelfRatings.ts';
import type { SelfRatingFile } from '../../domain/topics/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { readKidFile, writeKidFile } from './storage.ts';

export class JsonSelfRatingRepository
  extends OneFileSessions<'ratings', SelfRatingFile, SelfRatings>
  implements ISelfRatingRepository
{
  constructor() {
    super('ratings', SelfRatings.restore);
  }

  protected readValue(kidId: string): Promise<SelfRatingFile> {
    return readKidFile(kidId, 'ratings.json', {});
  }

  protected writeValue(kidId: string, value: SelfRatingFile): Promise<void> {
    return writeKidFile(kidId, 'ratings.json', value);
  }
}
