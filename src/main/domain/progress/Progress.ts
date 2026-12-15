import { Entity } from '../Entity.ts';
import { earnedBadges } from './badges.ts';
import { type Level, levelOfProfile } from './level.ts';
import { MAX_SESSION_STARS } from './rewards.ts';

export const REMEMBERED_SESSIONS = 20;

export type ProgressProps = {
  stars: number;
  streak: number;
  lastDay: string | null;
  badges: string[];
  countedSessions?: string[];
  levelFloor?: number;
  levelFloorStars?: number;
  overcomeBlocks?: string[];
  securedTopics?: string[];
};
export type Counted = { stars: unknown; total: unknown; correct: unknown };
export type LearningFacts = {
  secureWords?: number;
  securedTopics?: readonly string[];
  overcomeBlocks?: readonly string[];
  examPrepared?: boolean;
};

const known = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];

const unknownIn = (list: unknown, ids: readonly string[]): string[] => {
  const seen = new Set(known(list));
  return [...new Set(ids)].filter((id) => !seen.has(id));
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
    return levelOfProfile(this.#props);
  }

  overcome(tags: readonly string[]): string[] {
    return unknownIn(this.#props.overcomeBlocks, tags);
  }

  firstSecured(topicIds: readonly string[]): string[] {
    return unknownIn(this.#props.securedTopics, topicIds);
  }

  record(counted: Counted, today: string, sessionId?: string, learned: LearningFacts = {}): void {
    if (sessionId !== undefined && this.hasCounted(sessionId)) return;
    const p = this.#props;
    if (p.lastDay !== today) p.streak = p.lastDay === dayBefore(today) ? (p.streak || 0) + 1 : 1;
    p.lastDay = today;
    p.stars = (p.stars || 0) + Math.max(0, Math.min(MAX_SESSION_STARS, Number(counted.stars) || 0));
    const overcome = this.overcome(learned.overcomeBlocks ?? []);
    if (overcome.length) p.overcomeBlocks = [...known(p.overcomeBlocks), ...overcome];
    const secured = this.firstSecured(learned.securedTopics ?? []);
    if (secured.length) p.securedTopics = [...known(p.securedTopics), ...secured];
    if (!Array.isArray(p.badges)) p.badges = [];
    const badges = earnedBadges({
      streak: p.streak,
      total: Number(counted.total) || 0,
      correct: Number(counted.correct),
      secureWords: learned.secureWords,
      securedTopics: secured.length,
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
