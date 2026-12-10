import { Entity } from '../Entity.ts';
import { DATE } from './types.ts';

export type DayMinutes = Record<string, number>;
export type DayTimesFiles = { days: DayMinutes };

export class DayTimes extends Entity {
  #days: DayMinutes;

  private constructor(kidId: string, days: DayMinutes) {
    super(kidId);
    this.#days = { ...days };
  }

  static restore(kidId: string, days: DayMinutes | null | undefined): DayTimes {
    return new DayTimes(kidId, days && typeof days === 'object' ? days : {});
  }

  get days(): DayMinutes {
    return { ...this.#days };
  }

  set(change: Record<string, unknown>, today: string, maxMinutes: number): DayMinutes {
    const days = { ...this.#days };
    for (const [date, value] of Object.entries(change)) {
      if (!DATE.test(date) || date < today) continue;
      const minutes = Math.round(Number(value));
      if (Number.isFinite(minutes)) days[date] = Math.max(0, Math.min(maxMinutes, minutes));
    }
    for (const date of Object.keys(days)) if (date < today) delete days[date];
    this.#days = days;
    return this.days;
  }

  toFiles(): DayTimesFiles {
    return { days: this.days };
  }
}
