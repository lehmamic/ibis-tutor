import { Entity } from '../Entity.ts';
import { RuleError } from '../RuleError.ts';
import type { MissionConfirmed } from './events.ts';
import { cleanLines, cleanText } from './text.ts';
import type { ConfirmedBy, Mission, MissionEntry, MissionFile, MissionParts } from './types.ts';

export const WHY_LENGTH = 400;

export type MissionFiles = { missions: MissionFile };

export const isMission = (entry: MissionEntry | undefined): entry is Mission => !!entry && 'why' in entry;

export function cleanMission(parts: Partial<Record<keyof MissionParts, unknown>>): MissionParts {
  const mission = {
    why: cleanText(parts.why, WHY_LENGTH),
    success: cleanLines(parts.success),
    notNow: cleanLines(parts.notNow),
    frame: cleanLines(parts.frame),
  };
  if (!mission.why)
    throw new RuleError('Schreib auf, warum du das lernst.', 'A mission needs a why (1 to 3 sentences).');
  if (!mission.success.length)
    throw new RuleError(
      'Schreib auf, woran du merkst, dass es klappt.',
      'A mission needs at least one line under success (what success looks like).',
    );
  return mission;
}

const partsOf = ({ why, success, notNow, frame }: MissionParts): MissionParts => ({ why, success, notNow, frame });

export type ConfirmedAt = { today: string; now: string };

export class MissionBook extends Entity {
  #missions: MissionFile;

  private constructor(kidId: string, missions: MissionFile) {
    super(kidId);
    this.#missions = { ...missions };
  }

  static restore(kidId: string, missions: MissionFile): MissionBook {
    return new MissionBook(kidId, missions);
  }

  toFiles(): MissionFiles {
    return { missions: { ...this.#missions } };
  }

  forSubject(subject: string): Mission | undefined {
    const entry = this.#missions[subject];
    return isMission(entry) ? { ...entry } : undefined;
  }

  postponedOn(subject: string): string | undefined {
    const entry = this.#missions[subject];
    return entry && !isMission(entry) ? entry.postponed : undefined;
  }

  confirm(subject: string, parts: MissionParts, by: ConfirmedBy, { today, now }: ConfirmedAt): Mission {
    const before = this.forSubject(subject);
    const after = cleanMission(parts);
    this.#missions[subject] = { ...after, confirmedBy: by, updated: today };
    const event: MissionConfirmed = {
      type: 'MissionConfirmed',
      subject,
      ...(before ? { before: partsOf(before) } : {}),
      after,
      by,
      at: now,
    };
    this.raise(event);
    return this.forSubject(subject)!;
  }

  postpone(subject: string, today: string): void {
    if (!this.forSubject(subject)) this.#missions[subject] = { postponed: today };
  }
}
