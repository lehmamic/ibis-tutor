import fs from 'node:fs/promises';
import path from 'node:path';

import type { IAvatarRepository } from '../../application/abstractions/IAvatarRepository.ts';
import { AvatarCollection } from '../../domain/kids/AvatarCollection.ts';
import type { OwnAvatar } from '../../domain/kids/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { kidFolder, readKidFile, writeKidFile } from './storage.ts';

export class JsonAvatarRepository
  extends OneFileSessions<'avatars', OwnAvatar[], AvatarCollection>
  implements IAvatarRepository
{
  constructor() {
    super('avatars', AvatarCollection.restore);
  }

  protected readValue(kidId: string): Promise<OwnAvatar[]> {
    return readKidFile(kidId, 'avatars.json', []);
  }

  protected writeValue(kidId: string, value: OwnAvatar[]): Promise<void> {
    return writeKidFile(kidId, 'avatars.json', value);
  }

  // Why outside a unit of work: a new kid has none yet. An existing file is never written over.
  async create(kidId: string, avatars: OwnAvatar[]): Promise<void> {
    if (!avatars.length) return;
    try {
      await fs.access(path.join(kidFolder(kidId), 'avatars.json'));
      return;
    } catch {
      await writeKidFile(kidId, 'avatars.json', AvatarCollection.restore(kidId, avatars).list());
    }
  }
}
