// Progress.ts – What a kid collects by practising (profile.json): stars, the streak of days in a row, and badges.
// Every saved practice and every right task on a returned worksheet counts here, by the same rules:
//  • the streak: the same day keeps it, the day after adds one, a gap starts again at 1,
//  • a session brings 0 to 500 stars (anything else is cut),
//  • «7 Tage am Stück» after a streak of 7, «Alles richtig» for a session with every task right; each badge once.
import { Entity } from '../Entity.ts';

export const MAX_SESSION_STARS = 500;
export const WEEK_BADGE = '7 Tage am Stück';
export const ALL_RIGHT_BADGE = 'Alles richtig';

export type ProgressProps = { stars: number; streak: number; lastDay: string | null; badges: string[] };
export type Counted = { stars: unknown; total: unknown; correct: unknown };

// The day before ("2026-12-01" → "2026-11-30"), as a calendar date.
export const dayBefore = (day: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
};

export class Progress<P extends ProgressProps = ProgressProps> extends Entity {
  readonly #props: P;

  protected constructor(kidId: string, props: P) {
    super(kidId);
    this.#props = props;
  }

  static restore<P extends ProgressProps>(kidId: string, props: P): Progress<P> {
    return new Progress(kidId, props);
  }

  get state(): Readonly<P> {
    return this.#props;
  }

  protected get props(): P {
    return this.#props;
  }

  toFiles(): { profile: P } {
    return { profile: this.#props };
  }

  record(counted: Counted, today: string): void {
    const p = this.#props;
    if (p.lastDay !== today) p.streak = p.lastDay === dayBefore(today) ? (p.streak || 0) + 1 : 1;
    p.lastDay = today;
    p.stars = (p.stars || 0) + Math.max(0, Math.min(MAX_SESSION_STARS, Number(counted.stars) || 0));
    if (!Array.isArray(p.badges)) p.badges = [];
    if (p.streak >= 7 && !p.badges.includes(WEEK_BADGE)) p.badges.push(WEEK_BADGE);
    const total = Number(counted.total) || 0;
    if (total > 0 && Number(counted.correct) === total && !p.badges.includes(ALL_RIGHT_BADGE))
      p.badges.push(ALL_RIGHT_BADGE);
  }
}
