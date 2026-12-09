// SettingsAppMode.ts – Kids or adults (settings.json) and the adults' own profile (adultProfile.ts).
import { isAdults } from "../settings/settings.ts";
import { kidExists } from "../persistence/storage.ts";
import { ADULT_ID, adultProfileId, isAdultProfile } from "./adultProfile.ts";
import type { IAppMode } from "../../application/abstractions/IAppMode.ts";

export const appMode: IAppMode = {
  isAdults,
  isAdultProfile,
  // In the kids mode only kids/default is left out: an older profile the adults used (migration v3) may be a real kid's.
  hiddenFromList: (kidId) => (isAdults() ? isAdultProfile(kidId) : kidId === ADULT_ID),
  adultProfileId,
  knownAdultProfile: async () => ((await kidExists(ADULT_ID)) ? ADULT_ID : null),
};
