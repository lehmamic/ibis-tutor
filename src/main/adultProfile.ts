// adultProfile.ts – For adults (settings mode "adults") the app has one profile of its own: the folder kids/default.
// Nobody adds, chooses or deletes it. It is made when it is needed, and the settings page changes its
// name and learning time. In the kids mode it is hidden (the kids' list leaves it out).
import { kidExists, listKids, writeKidFile } from "./storage.ts";
import { DEFAULT_AVATAR } from "../shared/avatars.ts";
import type { Profile } from "../shared/types.ts";

export const ADULT_ID = "default";

// Makes kids/default when it is not there yet. Returns its id.
export async function createAdultProfile(): Promise<string> {
  if (await kidExists(ADULT_ID)) return ADULT_ID;
  const profile: Profile = {
    id: ADULT_ID, nickname: "", avatar: DEFAULT_AVATAR, age: 30, grade: "", goal: "", maxMinutes: 30, freeDays: [],
    stars: 0, streak: 0, lastDay: null, badges: [], created: new Date().toISOString(),
  };
  await writeKidFile(ADULT_ID, "profile.json", profile);
  await writeKidFile(ADULT_ID, "subjects.json", []); // subjects come from the material
  await writeKidFile(ADULT_ID, "appointments.json", []);
  return ADULT_ID;
}

// The profile adults learn with. Folders from before 1.0.0-alpha.5 have adult profiles of their own
// (made on the welcome page): then the first of them keeps its data, nothing is moved.
export async function adultProfileId(): Promise<string> {
  if (await kidExists(ADULT_ID)) return ADULT_ID;
  const older = (await listKids())[0];
  return older ? older.id : createAdultProfile();
}
