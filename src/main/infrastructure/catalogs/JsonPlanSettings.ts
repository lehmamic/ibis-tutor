// JsonPlanSettings.ts – The parents' limits from profile.json and the kid's time per day from days.json.
import type { IPlanSettings, PlanSettings } from '../../application/abstractions/IPlanSettings.ts';
import type { Profile } from '../../domain/kids/types.ts';
import { readKidFile, writeKidFile } from '../persistence/storage.ts';

export class JsonPlanSettings implements IPlanSettings {
  async read(kidId: string): Promise<PlanSettings> {
    const p = await readKidFile(kidId, 'profile.json', null as unknown as Profile);
    const days = await readKidFile(kidId, 'days.json', {});
    return {
      maxMinutes: p?.maxMinutes || 30,
      freeDays: p?.freeDays || [],
      dayLimits: days && typeof days === 'object' ? days : {},
    };
  }

  saveDays(kidId: string, days: Record<string, number>): Promise<void> {
    return writeKidFile(kidId, 'days.json', days);
  }
}
