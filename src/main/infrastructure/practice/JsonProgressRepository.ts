// JsonProgressRepository.ts – The kid's profile.json as one KidProfile (the whole profile is kept and written back,
// atomically). Loaded only by commands that take the profile lock, like kids:update and storage.addStars.
import type { IProfileRepository } from '../../application/abstractions/IProfileRepository.ts';
import type { IProgressRepository } from '../../application/abstractions/IProgressRepository.ts';
import { KidError } from '../../domain/KidError.ts';
import { KidProfile } from '../../domain/kids/KidProfile.ts';
import type { Profile } from '../../domain/kids/types.ts';
import { AggregateSessions } from '../persistence/AggregateSessions.ts';
import { readKidFile, writeKidFile } from '../persistence/storage.ts';

type ProfileFiles = { profile: Profile };

export class JsonProgressRepository
  extends AggregateSessions<ProfileFiles, KidProfile>
  implements IProgressRepository<Profile>, IProfileRepository
{
  protected readonly fileNames: readonly 'profile'[] = ['profile'];

  protected async readFiles(kidId: string): Promise<ProfileFiles> {
    return { profile: await readKidFile(kidId, 'profile.json', null as unknown as Profile) };
  }

  protected writeFile(kidId: string, _name: 'profile', content: Profile): Promise<void> {
    return writeKidFile(kidId, 'profile.json', content);
  }

  protected restore(kidId: string, files: ProfileFiles): KidProfile {
    if (!files.profile) throw new KidError('Kind nicht gefunden');
    return KidProfile.of(kidId, files.profile);
  }
}
