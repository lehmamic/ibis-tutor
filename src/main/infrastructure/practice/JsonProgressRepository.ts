import type { IProfileRepository } from '../../application/abstractions/IProfileRepository.ts';
import type { IProgressRepository } from '../../application/abstractions/IProgressRepository.ts';
import { KidError } from '../../domain/KidError.ts';
import { KidProfile } from '../../domain/kids/KidProfile.ts';
import { KID_NOT_FOUND } from '../../domain/kids/messages.ts';
import type { Profile } from '../../domain/kids/types.ts';
import { AggregateSessions } from '../persistence/AggregateSessions.ts';
import { kidExists, readKidFile, writeKidFile } from '../persistence/storage.ts';

type ProfileFiles = { profile: Profile };

// Why no lock here: only commands that take the profile lock load it.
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
    if (!files.profile) throw new KidError(KID_NOT_FOUND);
    return KidProfile.of(kidId, files.profile);
  }

  // Why outside a unit of work: a new kid has none yet. An existing profile is never written over.
  async create(profile: Profile): Promise<void> {
    if (await kidExists(profile.id)) return;
    await writeKidFile(profile.id, 'profile.json', profile);
  }
}
