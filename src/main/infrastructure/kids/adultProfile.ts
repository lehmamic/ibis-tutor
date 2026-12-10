// adultProfile.ts – For adults (settings mode "adults") the app has one profile of its own.
// Nobody adds, chooses or deletes it. settings.json → adultProfile names it; new folders get kids/default,
// older ones keep the profile migration v3 chose. The settings page changes its name and learning time,
// and the kids' list leaves it out (in the kids mode only kids/default, see kids:list).
import { DEFAULT_AVATAR } from '../../../shared/views/avatars.ts';
import type { Profile } from '../../domain/kids/types.ts';
import { kidExists, locked, writeKidFile } from '../persistence/storage.ts';
import { getSettings, saveSettings } from '../settings/settings.ts';

export const ADULT_ID = 'default';

export const isAdultProfile = (id: string): boolean => id === (getSettings().adultProfile ?? ADULT_ID);

// The profile adults learn with. Made (and saved in the settings) when there is none yet. It starts without
// subjects.json: the subjects come from the material (the first subject command writes the file).
// One call at a time: two at once could both make kids/default and write its files twice.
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
    await writeKidFile(ADULT_ID, 'profile.json', profile);
    await writeKidFile(ADULT_ID, 'appointments.json', []);
  }
  await saveSettings({ adultProfile: ADULT_ID });
  return ADULT_ID;
}
