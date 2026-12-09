// FileKidStore.ts – The kids' folders in the data folder (storage.ts): kids/<id>/profile.json and the other files.
import * as storage from "../persistence/storage.ts";
import type { IKidStore } from "../../application/abstractions/IKidStore.ts";

export const fileKidStore: IKidStore = {
  list: () => storage.listKids(),
  exists: (kidId) => storage.kidExists(kidId),
  async create(profile, subjects) {
    await storage.writeKidFile(profile.id, "profile.json", profile);
    await storage.writeKidFile(profile.id, "subjects.json", subjects);
    await storage.writeKidFile(profile.id, "appointments.json", []);
  },
  // Deleting moves the folder to deleted/, so nothing is lost by mistake.
  async remove(kidId) {
    await storage.deleteKid(kidId);
  },
  read: (kidId, name, fallback) => storage.readKidFile(kidId, name, fallback),
  writeProfile: (profile) => storage.writeKidFile(profile.id, "profile.json", profile),
  recentSessions: (kidId) => storage.recentSessions(kidId),
};
