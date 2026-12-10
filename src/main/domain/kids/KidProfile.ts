import { Progress } from '../progress/Progress.ts';
import type { ProfileChanged } from './events.ts';
import type { Profile } from './types.ts';

export const clampMinutes = (minutes: number): number => Math.min(120, Math.max(10, minutes));

export type ProfileChange = {
  nickname?: string;
  avatar?: string;
  age?: unknown;
  grade?: string;
  goal?: string;
  maxMinutes?: unknown;
  freeDays?: unknown;
};

const PLANNED = ['nickname', 'grade', 'goal', 'maxMinutes', 'age'] as const;

export class KidProfile extends Progress<Profile> {
  static of(kidId: string, props: Profile): KidProfile {
    return new KidProfile(kidId, props);
  }

  change(c: ProfileChange, { allowEmptyNickname = false } = {}): void {
    const p = this.props;
    const old = { ...p };
    if (c.nickname !== undefined) p.nickname = c.nickname || (allowEmptyNickname ? '' : p.nickname);
    if (c.avatar !== undefined) p.avatar = c.avatar;
    if (Array.isArray(c.freeDays))
      p.freeDays = c.freeDays.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6);
    const age = Number(c.age);
    if (c.age !== undefined && Number.isInteger(age) && age >= 6 && age <= 120) p.age = age;
    if (c.grade !== undefined) p.grade = c.grade;
    if (c.goal !== undefined) p.goal = c.goal;
    const minutes = Number(c.maxMinutes);
    if (c.maxMinutes !== undefined && Number.isFinite(minutes) && minutes > 0) p.maxMinutes = clampMinutes(minutes);
    const changed = Object.fromEntries(PLANNED.filter((f) => old[f] !== p[f]).map((f) => [f, p[f]]));
    if (Object.keys(changed).length) this.raise({ type: 'ProfileChanged', ...changed } as ProfileChanged);
  }
}
