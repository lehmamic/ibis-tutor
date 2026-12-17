import type { IAvatarRepository } from '../../src/main/application/abstractions/IAvatarRepository.ts';
import type { IProfileRepository } from '../../src/main/application/abstractions/IProfileRepository.ts';
import { KidError } from '../../src/main/domain/KidError.ts';
import { AvatarCollection } from '../../src/main/domain/kids/AvatarCollection.ts';
import { KidProfile } from '../../src/main/domain/kids/KidProfile.ts';
import type { OwnAvatar, Profile } from '../../src/main/domain/kids/types.ts';
import { AggregateSessions } from '../../src/main/infrastructure/persistence/AggregateSessions.ts';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export class InMemoryProfileRepository
  extends AggregateSessions<{ profile: Profile | null }, KidProfile>
  implements IProfileRepository
{
  readonly files: Map<string, Profile>;
  protected readonly fileNames: readonly 'profile'[] = ['profile'];

  constructor(files: Map<string, Profile> = new Map()) {
    super();
    this.files = files;
  }

  protected async readFiles(kidId: string): Promise<{ profile: Profile | null }> {
    const p = this.files.get(kidId);
    return { profile: p ? copy(p) : null };
  }

  protected async writeFile(kidId: string, _name: 'profile', content: Profile | null): Promise<void> {
    if (content) this.files.set(kidId, copy(content));
  }

  protected restore(kidId: string, files: { profile: Profile | null }): KidProfile {
    if (!files.profile) throw new KidError('Kind nicht gefunden');
    return KidProfile.of(kidId, files.profile);
  }

  async create(profile: Profile): Promise<void> {
    if (!this.files.has(profile.id)) this.files.set(profile.id, copy(profile));
  }
}

export class InMemoryAvatarRepository
  extends AggregateSessions<{ avatars: OwnAvatar[] }, AvatarCollection>
  implements IAvatarRepository
{
  readonly files = new Map<string, OwnAvatar[]>();
  protected readonly fileNames: readonly 'avatars'[] = ['avatars'];

  protected async readFiles(kidId: string): Promise<{ avatars: OwnAvatar[] }> {
    return { avatars: copy(this.files.get(kidId) ?? []) };
  }

  protected async writeFile(kidId: string, _name: 'avatars', content: OwnAvatar[]): Promise<void> {
    this.files.set(kidId, copy(content));
  }

  protected restore(kidId: string, files: { avatars: OwnAvatar[] }): AvatarCollection {
    return AvatarCollection.restore(kidId, files.avatars);
  }

  async create(kidId: string, avatars: OwnAvatar[]): Promise<void> {
    if (avatars.length && !this.files.has(kidId)) this.files.set(kidId, copy(avatars));
  }
}
