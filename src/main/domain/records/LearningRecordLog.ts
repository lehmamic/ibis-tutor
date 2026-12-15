import { Entity } from '../Entity.ts';
import { RuleError } from '../RuleError.ts';
import { cleanText } from '../workspace/text.ts';
import { type LearningRecord, RECORD_KINDS, type RecordAuthor, type RecordKind } from './types.ts';

export const TITLE_LENGTH = 80;
export const RECORD_TEXT_LENGTH = 400;
export const EXTRA_LENGTH = 300;
const MAX_TOPICS = 5;
export const MAX_RECORD_ITEMS = 200;
const NUMBER_DIGITS = 4;

export type RecordFiles = { records: LearningRecord[] };

export type RecordInput = {
  subject: string;
  topicIds?: string[];
  kind: RecordKind;
  title?: unknown;
  text?: unknown;
  evidence?: unknown;
  implications?: unknown;
  itemIds?: readonly string[];
};

export type RecordCorrection = { title?: unknown; text?: unknown; evidence?: unknown; implications?: unknown };

export const formatNumber = (n: number): string => `LR-${String(n).padStart(NUMBER_DIGITS, '0')}`;

export const parseNumber = (value: unknown): number | undefined => {
  const match = /^(?:LR-)?0*(\d{1,6})$/i.exec(String(value ?? '').trim());
  return match ? Number(match[1]) : undefined;
};

const recordGone = (n: number) =>
  new RuleError(`${formatNumber(n)} gibt es nicht.`, `Unknown learning record ${formatNumber(n)}.`);

const optional = (key: 'evidence' | 'implications', value: unknown) => {
  const clean = cleanText(value, EXTRA_LENGTH);
  return clean ? { [key]: clean } : {};
};

const copy = (r: LearningRecord): LearningRecord => ({
  ...r,
  topicIds: [...r.topicIds],
  ...(r.itemIds ? { itemIds: [...r.itemIds] } : {}),
});

const itemsOf = (ids: readonly string[] | undefined) => {
  const unique = [...new Set(ids ?? [])].slice(0, MAX_RECORD_ITEMS);
  return unique.length ? { itemIds: unique } : {};
};

export class LearningRecordLog extends Entity {
  #records: LearningRecord[];

  private constructor(kidId: string, records: LearningRecord[]) {
    super(kidId);
    this.#records = records.map(copy);
  }

  static restore(kidId: string, records: LearningRecord[]): LearningRecordLog {
    return new LearningRecordLog(kidId, records);
  }

  toFiles(): RecordFiles {
    return { records: this.list() };
  }

  list(filter: { subject?: string; activeOnly?: boolean } = {}): LearningRecord[] {
    return this.#records
      .filter((r) => !filter.subject || r.subject === filter.subject)
      .filter((r) => !filter.activeOnly || r.supersededBy === undefined)
      .map(copy);
  }

  priorKnowledgeItems(): Set<string> {
    return new Set(
      this.#records
        .filter((r) => r.kind === 'priorKnowledge' && r.supersededBy === undefined)
        .flatMap((r) => r.itemIds ?? []),
    );
  }

  add(input: RecordInput, by: RecordAuthor, now: string, supersedes?: number): LearningRecord {
    if (!RECORD_KINDS.includes(input.kind))
      throw new RuleError('Diese Art von Eintrag gibt es nicht.', `kind is one of ${RECORD_KINDS.join(', ')}.`);
    if (input.kind === 'missionChanged' && by !== 'app')
      throw new RuleError(
        'Eine geänderte Mission trägt die App selbst ein.',
        'missionChanged records are written by the app when a mission changes; propose the mission instead.',
      );
    if (input.kind === 'wobbling' && supersedes === undefined)
      throw new RuleError(
        '«Wackelt wieder» ersetzt immer einen Eintrag.',
        'A wobbling record replaces the active record that said the topic is secure: send supersedes.',
      );
    const title = cleanText(input.title, TITLE_LENGTH);
    const text = cleanText(input.text, RECORD_TEXT_LENGTH);
    if (!title || !text)
      throw new RuleError(
        'Ein Eintrag braucht einen Titel und einen Text.',
        'A learning record needs a title and a text (1 to 3 sentences).',
      );
    const old = supersedes === undefined ? undefined : this.#active(supersedes, input.subject);
    const record: LearningRecord = {
      number: this.#nextNumber(),
      subject: input.subject,
      topicIds: [...new Set(input.topicIds ?? [])].slice(0, MAX_TOPICS),
      kind: input.kind,
      title,
      text,
      ...optional('evidence', input.evidence),
      ...optional('implications', input.implications),
      ...itemsOf(input.itemIds),
      created: now,
      by,
    };
    if (old) old.supersededBy = record.number;
    this.#records.push(record);
    return copy(record);
  }

  correct(n: number, change: RecordCorrection): LearningRecord {
    const record = this.#records.find((r) => r.number === n);
    if (!record) throw recordGone(n);
    const title = change.title === undefined ? record.title : cleanText(change.title, TITLE_LENGTH);
    const text = change.text === undefined ? record.text : cleanText(change.text, RECORD_TEXT_LENGTH);
    if (!title || !text)
      throw new RuleError(
        'Ein Eintrag braucht einen Titel und einen Text.',
        'A learning record needs a title and a text.',
      );
    record.title = title;
    record.text = text;
    for (const key of ['evidence', 'implications'] as const) {
      if (change[key] === undefined) continue;
      const clean = cleanText(change[key], EXTRA_LENGTH);
      if (clean) record[key] = clean;
      else delete record[key];
    }
    return copy(record);
  }

  #active(n: number, subject: string): LearningRecord {
    const record = this.#records.find((r) => r.number === n);
    if (!record) throw recordGone(n);
    if (record.subject !== subject)
      throw new RuleError(
        'Dieser Eintrag gehört zu einem anderen Fach.',
        `${formatNumber(n)} belongs to another subject.`,
      );
    if (record.supersededBy !== undefined)
      throw new RuleError(
        `${formatNumber(n)} ist schon ersetzt.`,
        `${formatNumber(n)} is superseded by ${formatNumber(record.supersededBy)} already; supersede that one.`,
      );
    return record;
  }

  #nextNumber(): number {
    return this.#records.reduce((max, r) => Math.max(max, r.number), 0) + 1;
  }
}
