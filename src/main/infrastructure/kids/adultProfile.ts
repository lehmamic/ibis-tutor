import { DEFAULT_AVATAR } from '../../../shared/views/avatars.ts';
import { KidProfile } from '../../domain/kids/KidProfile.ts';
import { kidExists, locked } from '../persistence/storage.ts';
import { JsonProgressRepository } from '../practice/JsonProgressRepository.ts';
import { getSettings, saveSettings } from '../settings/settings.ts';
import { systemClock } from '../system/SystemClock.ts';

export const ADULT_ID = 'default';
const ADULT_AGE = 30;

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
    const adult = KidProfile.create({
      id: ADULT_ID,
      created: systemClock.now(),
      nickname: '',
      avatar: DEFAULT_AVATAR,
      age: ADULT_AGE,
      freeDays: [],
    });
    await profiles.create(adult.state);
  }
  await saveSettings({ adultProfile: ADULT_ID });
  return ADULT_ID;
}
