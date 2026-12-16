import { Entity } from '../Entity.ts';
import { RuleError } from '../RuleError.ts';
import type { ReferenceUpdated, ReferenceWithdrawn } from './events.ts';
import type { TopicMatch } from './LessonBook.ts';
import type { LessonApprover, ReferenceDraft, ReferenceProps, ReferencesFile, ReferenceVersion } from './types.ts';

export type NewVersion = {
  id: string;
  subject: string;
  topicId: string;
  draft: ReferenceDraft;
  jobId: string;
  created: string;
  by: LessonApprover;
  lessonIds: readonly string[];
  restart: boolean;
};

export const referenceGone = (): RuleError =>
  new RuleError(
    'Zu diesem Thema gibt es noch keinen Spickzettel.',
    'The topic has no reference sheet yet. Ask for one with request_reference.',
  );

const copy = (sheet: ReferenceProps): ReferenceProps => structuredClone(sheet);

export const currentVersion = (sheet: Pick<ReferenceProps, 'versions'>): ReferenceVersion | undefined =>
  sheet.versions.at(-1);

const cites = (version: ReferenceVersion | undefined, materialId: string) =>
  !!version &&
  (version.mainSource.materialId === materialId ||
    version.blocks.some((b) => 'source' in b && b.source.materialId === materialId));

const newest = (sheet: ReferenceProps) => currentVersion(sheet)?.created ?? '';

const readyFirst = (a: ReferenceProps, b: ReferenceProps) =>
  Number(b.status === 'ready') - Number(a.status === 'ready') || newest(b).localeCompare(newest(a));

const lists = (sheet: ReferenceProps, lessonId: string) => sheet.versions.some((v) => v.lessonIds.includes(lessonId));

export class ReferenceBook extends Entity {
  readonly #sheets: ReferenceProps[];

  private constructor(kidId: string, file: ReferencesFile) {
    super(kidId);
    this.#sheets = file.map(copy);
  }

  static restore(kidId: string, file: ReferencesFile): ReferenceBook {
    return new ReferenceBook(kidId, file);
  }

  toFiles(): { references: ReferencesFile } {
    return { references: this.#sheets.map(copy) };
  }

  list(): ReferenceProps[] {
    return this.#sheets.map(copy);
  }

  // Why a ready sheet first, then the newest: after a topic merge two sheets can belong to one topic, and a withdrawn
  // sheet of the merged topic must not hide the ready sheet that Ibis keeps extending.
  #ofTopic(match: TopicMatch): ReferenceProps | undefined {
    return this.#sheets.filter((s) => match(s.topicId) && s.versions.length).sort(readyFirst)[0];
  }

  ofTopic(match: TopicMatch): ReferenceProps | undefined {
    const sheet = this.#ofTopic(match);
    return sheet && copy(sheet);
  }

  ready(match: TopicMatch): ReferenceProps {
    const sheet = this.ofTopic(match);
    if (!sheet || sheet.status !== 'ready') throw referenceGone();
    return sheet;
  }

  // Why empty for a withdrawn sheet: a restart writes the sheet from all ready lessons again.
  covered(match: TopicMatch): Set<string> {
    const sheet = this.#ofTopic(match);
    if (!sheet || sheet.status === 'withdrawn') return new Set();
    return new Set(sheet.versions.flatMap((v) => v.lessonIds));
  }

  // Why a new version and never an overwrite: the sheet grows with each lesson, and the parents see every version.
  // Why null for a withdrawn sheet without restart: only Ibis' request_reference brings a withdrawn sheet back.
  addVersion(input: NewVersion, match: TopicMatch): ReferenceProps | null {
    const known = this.#sheets.find((s) => s.versions.some((v) => v.jobId === input.jobId));
    if (known) return copy(known);
    let sheet = this.#ofTopic(match);
    if (sheet?.status === 'withdrawn' && !input.restart) return null;
    if (!sheet) {
      sheet = { id: input.id, subject: input.subject, topicId: input.topicId, status: 'ready', versions: [] };
      this.#sheets.push(sheet);
    }
    const version: ReferenceVersion = {
      ...structuredClone(input.draft),
      version: sheet.versions.length + 1,
      jobId: input.jobId,
      created: input.created,
      by: input.by,
      lessonIds: [...input.lessonIds],
    };
    sheet.versions.push(version);
    sheet.status = 'ready';
    const event: ReferenceUpdated = {
      type: 'ReferenceUpdated',
      referenceId: sheet.id,
      topicId: sheet.topicId,
      title: version.title,
      version: version.version,
      by: version.by,
    };
    this.raise(event);
    return copy(sheet);
  }

  withdraw(referenceId: string): boolean {
    const sheet = this.#sheets.find((s) => s.id === referenceId);
    if (!sheet || sheet.status === 'withdrawn') return false;
    sheet.status = 'withdrawn';
    const event: ReferenceWithdrawn = {
      type: 'ReferenceWithdrawn',
      referenceId,
      topicId: sheet.topicId,
      title: currentVersion(sheet)?.title ?? '',
    };
    this.raise(event);
    return true;
  }

  withdrawCiting(materialId: string): string[] {
    return this.#withdrawWhere((sheet) => cites(currentVersion(sheet), materialId));
  }

  // Why every version: each version lists only the lessons new in it, and the current text still holds the older ones.
  withdrawListing(lessonId: string): string[] {
    return this.#withdrawWhere((sheet) => lists(sheet, lessonId));
  }

  #withdrawWhere(holds: (sheet: ReferenceProps) => boolean): string[] {
    return this.#sheets
      .filter((s) => s.status === 'ready' && holds(s))
      .map((s) => s.id)
      .filter((id) => this.withdraw(id));
  }
}
