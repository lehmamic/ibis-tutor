import { Entity } from '../Entity.ts';

export const MAX_SESSION_STARS = 500;
export const WEEK_BADGE = '7 Tage am Stück';
export const ALL_RIGHT_BADGE = 'Alles richtig';
export const REMEMBERED_SESSIONS = 20;

export type ProgressProps = {
  stars: number;
  streak: number;
  lastDay: string | null;
  badges: string[];
  countedSessions?: string[];
};
export type Counted = { stars: unknown; total: unknown; correct: unknown };

export const dayBefore = (day: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  // Why UTC: the day is a calendar date; local time could shift it across a daylight saving change.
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

  hasCounted(sessionId: string): boolean {
    const counted = this.#props.countedSessions;
    return Array.isArray(counted) && counted.includes(sessionId);
  }

  record(counted: Counted, today: string, sessionId?: string): void {
    if (sessionId !== undefined && this.hasCounted(sessionId)) return;
    const p = this.#props;
    if (p.lastDay !== today) p.streak = p.lastDay === dayBefore(today) ? (p.streak || 0) + 1 : 1;
    p.lastDay = today;
    p.stars = (p.stars || 0) + Math.max(0, Math.min(MAX_SESSION_STARS, Number(counted.stars) || 0));
    if (!Array.isArray(p.badges)) p.badges = [];
    if (p.streak >= 7 && !p.badges.includes(WEEK_BADGE)) p.badges.push(WEEK_BADGE);
    const total = Number(counted.total) || 0;
    if (total > 0 && Number(counted.correct) === total && !p.badges.includes(ALL_RIGHT_BADGE))
      p.badges.push(ALL_RIGHT_BADGE);
    if (sessionId !== undefined) this.#remember(sessionId);
  }

  #remember(sessionId: string): void {
    const p = this.#props;
    const earlier = Array.isArray(p.countedSessions) ? p.countedSessions.filter((id) => typeof id === 'string') : [];
    p.countedSessions = [...earlier, sessionId].slice(-REMEMBERED_SESSIONS);
  }
}
