import type { IDayTimesRepository } from '../../application/abstractions/IDayTimesRepository.ts';
import type { IPlanSettings, PlanSettings } from '../../application/abstractions/IPlanSettings.ts';
import type { IProfileRepository } from '../../application/abstractions/IProfileRepository.ts';
import { KidError } from '../../domain/KidError.ts';
import type { KidProfile } from '../../domain/kids/KidProfile.ts';

const DEFAULT_MAX_MINUTES = 30;

export class JsonPlanSettings implements IPlanSettings {
  readonly #days: Pick<IDayTimesRepository, 'read'>;
  readonly #profiles: Pick<IProfileRepository, 'read'>;

  constructor(days: Pick<IDayTimesRepository, 'read'>, profiles: Pick<IProfileRepository, 'read'>) {
    this.#days = days;
    this.#profiles = profiles;
  }

  async read(kidId: string): Promise<PlanSettings> {
    const [profile, days] = await Promise.all([this.#profileOf(kidId), this.#days.read(kidId)]);
    return {
      maxMinutes: profile?.state.maxMinutes || DEFAULT_MAX_MINUTES,
      freeDays: profile?.state.freeDays || [],
      dayLimits: days.days,
    };
  }

  // Why a missing profile is no error here: a broken or old kid folder still gets the default limits.
  #profileOf(kidId: string): Promise<KidProfile | null> {
    return this.#profiles.read(kidId).catch((e: unknown) => (e instanceof KidError ? null : Promise.reject(e)));
  }
}
