import { DEFAULT_AVATAR } from '../../../shared/views/avatars.ts';
import type { Profile } from '../../domain/kids/types.ts';
import { kidExists, locked } from '../persistence/storage.ts';
import { JsonProgressRepository } from '../practice/JsonProgressRepository.ts';
import { getSettings, saveSettings } from '../settings/settings.ts';

export const ADULT_ID = 'default';

const profiles = new JsonProgressRepository();

export const isAdultProfile = (id: string): boolean => id === (getSettings().adultProfile ?? ADULT_ID);

// Why the lock: two calls at once could both make kids/default and write its files twice.
// Why no subjects.json: the subjects come from the material (the first subject command writes the file).
export function adultProfileId(): Promise<string> {
  return locked('adult-profile', findOrMake);
}
async function findOrMake(): Promise<string> {
  const chosen = getSettings().adultProfile;
  if (chosen && (await kidExists(chosen))) return chosen;
  if (!(await kidExists(ADULT_ID))) {
    const profile: Profile = {
      id: ADULT_ID,
      nickname: '',
      avatar: DEFAULT_AVATAR,
      age: 30,
      grade: '',
      goal: '',
      maxMinutes: 30,
      freeDays: [],
      stars: 0,
      streak: 0,
      lastDay: null,
      badges: [],
      created: new Date().toISOString(),
    };
    await profiles.create(profile);
  }
  await saveSettings({ adultProfile: ADULT_ID });
  return ADULT_ID;
}
