import { Progress } from '../progress/Progress.ts';
import type { ProfileChanged } from './events.ts';
import type { Profile } from './types.ts';

export const MIN_DAY_MINUTES = 10;
export const MAX_DAY_MINUTES = 120;
export const clampMinutes = (minutes: number): number => Math.min(MAX_DAY_MINUTES, Math.max(MIN_DAY_MINUTES, minutes));

export const DEFAULT_AGE = 11;
export const DEFAULT_MINUTES = 30;
export const DEFAULT_FREE_DAYS = [3, 6];
const ID_PREFIX_LENGTH = 20;
const ADULT_AGE = 30;
export const MIN_AGE = 6;
export const MAX_AGE = 120;

const validAge = (value: unknown): number | undefined => {
  const age = Number(value);
  return Number.isInteger(age) && age >= MIN_AGE && age <= MAX_AGE ? age : undefined;
};

export type NewKid = {
  id: string;
  created: string;
  nickname: string;
  avatar: string;
  age?: unknown;
  grade?: string;
  about?: string;
  maxMinutes?: unknown;
  freeDays?: number[];
};

export const kidIdPrefix = (nickname: string): string =>
  nickname
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, ID_PREFIX_LENGTH)
    .replace(/^-|-$/g, '') || 'kid';

export type ProfileChange = {
  nickname?: string;
  avatar?: string;
  age?: unknown;
  grade?: string;
  about?: string;
  maxMinutes?: unknown;
  freeDays?: unknown;
};

const PLANNED = ['nickname', 'grade', 'about', 'maxMinutes', 'age'] as const;

export type PlanDefaults = { maxMinutes: number; freeDays: number[] };

export type NewAdult = { id: string; created: string; avatar: string };

export class KidProfile extends Progress<Profile> {
  static of(kidId: string, props: Profile): KidProfile {
    return new KidProfile(kidId, props);
  }

  static create(kid: NewKid): KidProfile {
    return new KidProfile(kid.id, {
      id: kid.id,
      nickname: kid.nickname,
      avatar: kid.avatar,
      age: validAge(kid.age) ?? DEFAULT_AGE,
      grade: kid.grade ?? '',
      about: kid.about ?? '',
      maxMinutes: clampMinutes(Number(kid.maxMinutes) || DEFAULT_MINUTES),
      freeDays: [...(kid.freeDays ?? DEFAULT_FREE_DAYS)],
      stars: 0,
      streak: 0,
      lastDay: null,
      badges: [],
      created: kid.created,
    });
  }

  static createAdult(adult: NewAdult): KidProfile {
    return KidProfile.create({ ...adult, nickname: '', age: ADULT_AGE, freeDays: [] });
  }

  static planDefaults(profile: KidProfile | null): PlanDefaults {
    return {
      maxMinutes: profile?.state.maxMinutes || DEFAULT_MINUTES,
      freeDays: [...(profile?.state.freeDays ?? DEFAULT_FREE_DAYS)],
    };
  }

  change(c: ProfileChange, { allowEmptyNickname = false } = {}): void {
    const p = this.props;
    const old = { ...p };
    if (c.nickname !== undefined) p.nickname = c.nickname || (allowEmptyNickname ? '' : p.nickname);
    if (c.avatar !== undefined) p.avatar = c.avatar;
    if (Array.isArray(c.freeDays))
      p.freeDays = c.freeDays.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6);
    const age = validAge(c.age);
    if (age !== undefined) p.age = age;
    if (c.grade !== undefined) p.grade = c.grade;
    if (c.about !== undefined) p.about = c.about;
    const minutes = Number(c.maxMinutes);
    if (c.maxMinutes !== undefined && Number.isFinite(minutes) && minutes > 0) p.maxMinutes = clampMinutes(minutes);
    const changed = Object.fromEntries(PLANNED.filter((f) => old[f] !== p[f]).map((f) => [f, p[f]]));
    if (Object.keys(changed).length) this.raise({ type: 'ProfileChanged', ...changed } as ProfileChanged);
  }
}
