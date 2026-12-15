import { Entity } from '../Entity.ts';
import { earnedBadges } from './badges.ts';
import { type Level, levelFromStars } from './level.ts';
import { MAX_SESSION_STARS } from './rewards.ts';

export const REMEMBERED_SESSIONS = 20;

export type ProgressProps = {
  stars: number;
  streak: number;
  lastDay: string | null;
  badges: string[];
  countedSessions?: string[];
  levelFloor?: number;
  overcomeBlocks?: string[];
};
export type Counted = { stars: unknown; total: unknown; correct: unknown };
export type LearningFacts = {
  secureWords?: number;
  securedTopics?: number;
  overcomeBlocks?: readonly string[];
  examPrepared?: boolean;
};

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

  get level(): Level {
    return levelFromStars(this.#props.stars, this.#props.levelFloor);
  }

  overcome(tags: readonly string[]): string[] {
    const known = new Set(Array.isArray(this.#props.overcomeBlocks) ? this.#props.overcomeBlocks : []);
    return [...new Set(tags)].filter((tag) => !known.has(tag));
  }

  record(counted: Counted, today: string, sessionId?: string, learned: LearningFacts = {}): void {
    if (sessionId !== undefined && this.hasCounted(sessionId)) return;
    const p = this.#props;
    if (p.lastDay !== today) p.streak = p.lastDay === dayBefore(today) ? (p.streak || 0) + 1 : 1;
    p.lastDay = today;
    p.stars = (p.stars || 0) + Math.max(0, Math.min(MAX_SESSION_STARS, Number(counted.stars) || 0));
    const overcome = this.overcome(learned.overcomeBlocks ?? []);
    if (overcome.length) p.overcomeBlocks = [...(Array.isArray(p.overcomeBlocks) ? p.overcomeBlocks : []), ...overcome];
    if (!Array.isArray(p.badges)) p.badges = [];
    const badges = earnedBadges({
      streak: p.streak,
      total: Number(counted.total) || 0,
      correct: Number(counted.correct),
      secureWords: learned.secureWords,
      securedTopics: learned.securedTopics,
      overcomeBlocks: overcome.length,
      examPrepared: learned.examPrepared,
    });
    for (const badge of badges) if (!p.badges.includes(badge)) p.badges.push(badge);
    if (sessionId !== undefined) this.#remember(sessionId);
  }

  #remember(sessionId: string): void {
    const p = this.#props;
    const earlier = Array.isArray(p.countedSessions) ? p.countedSessions.filter((id) => typeof id === 'string') : [];
    p.countedSessions = [...earlier, sessionId].slice(-REMEMBERED_SESSIONS);
  }
}
