import type { IKidStore } from '../../application/abstractions/IKidStore.ts';
import * as storage from '../persistence/storage.ts';

export const fileKidStore: IKidStore = {
  list: () => storage.listKids(),
  exists: (kidId) => storage.kidExists(kidId),
  async create(profile) {
    await storage.writeKidFile(profile.id, 'profile.json', profile);
    await storage.writeKidFile(profile.id, 'appointments.json', []);
  },
  async remove(kidId) {
    await storage.deleteKid(kidId);
  },
  read: (kidId, name, fallback) => storage.readKidFile(kidId, name, fallback),
  recentSessions: (kidId) => storage.recentSessions(kidId),
};
