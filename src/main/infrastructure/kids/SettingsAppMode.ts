import type { IAppMode } from '../../application/abstractions/IAppMode.ts';
import { kidExists } from '../persistence/storage.ts';
import { isAdults } from '../settings/settings.ts';
import { ADULT_ID, adultProfileId, isAdultProfile } from './adultProfile.ts';

export const appMode: IAppMode = {
  isAdults,
  isAdultProfile,
  // Why only kids/default in the kids mode: an older profile the adults used (migration v3) may be a real kid's.
  hiddenFromList: (kidId) => (isAdults() ? isAdultProfile(kidId) : kidId === ADULT_ID),
  adultProfileId,
  knownAdultProfile: async () => ((await kidExists(ADULT_ID)) ? ADULT_ID : null),
};
