import { KidError } from '../../domain/KidError.ts';
import { KidProfile } from '../../domain/kids/KidProfile.ts';
import { withSuggestions } from '../../domain/practice/amounts.ts';
import type { IDayTimesRepository } from '../abstractions/IDayTimesRepository.ts';
import type { IPlanSettings, PlanSettings } from '../abstractions/IPlanSettings.ts';
import type { IProfileRepository } from '../abstractions/IProfileRepository.ts';
import type { ISettings } from '../abstractions/ISettings.ts';

export class PlanSettingsReader implements IPlanSettings {
  readonly #days: Pick<IDayTimesRepository, 'read'>;
  readonly #profiles: Pick<IProfileRepository, 'read'>;
  readonly #settings: Pick<ISettings, 'amounts'>;

  constructor(
    days: Pick<IDayTimesRepository, 'read'>,
    profiles: Pick<IProfileRepository, 'read'>,
    settings: Pick<ISettings, 'amounts'>,
  ) {
    this.#days = days;
    this.#profiles = profiles;
    this.#settings = settings;
  }

  async read(kidId: string): Promise<PlanSettings> {
    const [profile, days] = await Promise.all([this.#profileOf(kidId), this.#days.read(kidId)]);
    return {
      ...KidProfile.planDefaults(profile),
      dayLimits: days.days,
      amounts: withSuggestions(this.#settings.amounts()),
    };
  }

  // Why a missing profile is no error here: a broken or old kid folder still gets the default limits.
  #profileOf(kidId: string): Promise<KidProfile | null> {
    return this.#profiles.read(kidId).catch((e: unknown) => (e instanceof KidError ? null : Promise.reject(e)));
  }
}
