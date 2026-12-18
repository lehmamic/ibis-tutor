import { Entity } from '../Entity.ts';
import type { GoalBook } from '../goals/GoalBook.ts';
import { KidError } from '../KidError.ts';
import type { SubjectList } from '../subjects/SubjectList.ts';
import { SUBJECT_NAME_NEEDED } from '../subjects/SubjectList.ts';
import { cleanName, DEFAULT_TOPIC, NAME_NEEDED, sameName, TOPIC_GONE } from '../topics/Topic.ts';
import type { NewTopic, TopicBook } from '../topics/TopicBook.ts';
import type { MaterialCorrected } from './events.ts';
import { isHomework } from './homework.ts';
import type { MaterialJob } from './MaterialJob.ts';
import type { Job, MaterialEntry as MaterialView, MaterialFile } from './types.ts';

export const MATERIAL_GONE = 'Dieses Material gibt es nicht mehr. Lade die Seite neu.';
export const STILL_READING = 'Ibis liest dieses Material noch. Versuch es gleich nochmals.';
export const FILE_GONE = 'Diese Datei gehört nicht mehr zu diesem Material. Lade die Seite neu.';
export const ONLY_BEFORE_APPROVAL = 'Dateien kann man nur vor der Freigabe ändern.';

export type MaterialChange = {
  subject?: string;
  subjectName?: string;
  topicId?: string;
  topicName?: string;
  topics?: string[];
  goalId?: string;
};

export type CorrectionContext = {
  by: 'kid' | 'parents';
  subjects: SubjectList;
  topics: TopicBook;
  goals: GoalBook;
  palette: readonly string[];
  fresh: () => NewTopic;
};

export type Correction = {
  approved: boolean;
  moving: boolean;
  before: string;
  oldTopic?: string;
  moveTo?: string;
  left?: string;
  tag?: string;
};

const baseName = (file: string) => file.replace(/^.*[\\/]/, '');

const text = (s: unknown, n: number) =>
  String(s ?? '')
    .trim()
    .slice(0, n);

export class MaterialEntry extends Entity {
  #file: MaterialFile;
  readonly #job: MaterialJob<Job> | null;
  #removed = false;
  #changed = false;

  private constructor(kidId: string, file: MaterialFile, job: MaterialJob<Job> | null) {
    super(kidId);
    this.#file = file;
    this.#job = job;
  }

  static restore(kidId: string, file: MaterialFile, job: MaterialJob<Job> | null): MaterialEntry {
    return new MaterialEntry(kidId, file, job);
  }

  static upload(kidId: string, file: MaterialFile, job: MaterialJob<Job>): MaterialEntry {
    return new MaterialEntry(kidId, file, job);
  }

  get file(): Readonly<MaterialFile> {
    return this.#file;
  }

  get job(): MaterialJob<Job> | null {
    return this.#job;
  }

  get removed(): boolean {
    return this.#removed;
  }

  get changed(): boolean {
    return this.#changed;
  }

  #fixable(file: string): MaterialJob<Job> {
    const job = this.#job;
    if (!job) throw new KidError(MATERIAL_GONE);
    if (job.state.status === 'running') throw new KidError(STILL_READING);
    if (job.state.status !== 'waiting' && job.state.status !== 'failed') throw new KidError(ONLY_BEFORE_APPROVAL);
    if (!this.#file.files.some((f) => baseName(f) === file)) throw new KidError(FILE_GONE);
    return job;
  }

  // Why words and tasks without a file stay: Claude did not say where they came from, so they may belong to another.
  removeFile(file: string): number {
    const job = this.#fixable(file);
    this.#file = { ...this.#file, files: this.#file.files.filter((f) => baseName(f) !== file) };
    this.#changed = true;
    job.dropFile(file);
    return this.#file.files.length;
  }

  replaceFile(file: string, upload: string): void {
    const job = this.#fixable(file);
    this.#file = { ...this.#file, files: this.#file.files.map((f) => (baseName(f) === file ? upload : f)) };
    this.#changed = true;
    job.reread('inbox');
  }

  #changeable(by: CorrectionContext['by']): Job {
    const job = this.#job?.props;
    if (!job) throw new KidError('Zu diesem Material fehlt, was Ibis darin gefunden hat. Lade es nochmals hoch.');
    if (job.status === 'running') throw new KidError(STILL_READING);
    if (by === 'kid' && !['waiting', 'failed'].includes(job.status))
      throw new KidError('Nur die Eltern können freigegebenes Material ändern.');
    return job;
  }

  correct(change: MaterialChange, ctx: CorrectionContext): Correction {
    const job = this.#changeable(ctx.by);
    if (change.goalId && !ctx.goals.goal(change.goalId))
      throw new KidError('Dieses Ziel gibt es nicht mehr. Lade die Seite neu.');
    const approved = job.status === 'approved';

    let subject = change.subject !== undefined ? ctx.subjects.byId(change.subject) : undefined;
    if (change.subject !== undefined && !subject)
      throw new KidError('Dieses Fach gibt es nicht mehr. Lade die Seite neu.');
    let newSubject = '';
    if (change.subjectName !== undefined) {
      const name = text(change.subjectName, 30);
      if (!name) throw new KidError(SUBJECT_NAME_NEEDED);
      subject =
        ctx.subjects.named(name) ?? (approved ? ctx.subjects.findOrMake({ name }, true, ctx.palette) : undefined);
      if (!subject) newSubject = name;
    }

    const before = job.subjectId;
    const moving = !!subject && !!before && before !== subject.id;
    const oldTopic = ctx.topics.canonical(job.topicId);
    if (subject) {
      job.subjectId = subject.id;
      job.subject = subject.name;
      delete job.suggestedSubject;
    }
    if (newSubject) {
      if (oldTopic) job.suggestedTopic = oldTopic.name;
      job.subjectId = '';
      job.subject = '';
      job.suggestedSubject = newSubject;
      delete job.topicId;
    }
    const topicChange = change.topicId !== undefined || change.topicName !== undefined;
    if (moving) {
      if (approved && topicChange) delete job.topicId;
      else if (approved)
        job.topicId = ctx.topics.findOrAdd(subject!.id, oldTopic?.name || DEFAULT_TOPIC, 'material', ctx.fresh()).id;
      else {
        delete job.topicId;
        if (oldTopic) job.suggestedTopic = oldTopic.name;
      }
    }

    let moveTo: string | undefined;
    if (topicChange) {
      const name = cleanName(change.topicName);
      const target = change.topicId
        ? ctx.topics.canonical(change.topicId)
        : ctx.topics.live().find((t) => t.subject === job.subjectId && sameName(t.name, name));
      if (change.topicId && (!target || target.subject !== job.subjectId)) throw new KidError(TOPIC_GONE);
      if (!target && !name) throw new KidError(NAME_NEEDED);
      if (approved) moveTo = (target ?? ctx.topics.findOrAdd(job.subjectId, name, 'material', ctx.fresh())).id;
      else if (target) {
        job.topicId = target.id;
        delete job.suggestedTopic;
      } else {
        delete job.topicId;
        job.suggestedTopic = name;
      }
    }
    // Why a suggestion again: reading it again finds the topic in the new subject (a chosen topic belonged to the
    // old one).
    if (topicChange) job.chosen = 'topic';
    else if (change.subject !== undefined || change.subjectName !== undefined) job.chosen = 'subject';
    if (change.topics)
      job.topics = change.topics
        .map((t) => text(t, 60))
        .filter(Boolean)
        .slice(0, 8);
    if (change.goalId !== undefined) {
      if (change.goalId) job.goalId = change.goalId;
      else delete job.goalId;
    }
    // Why drop the goal: Ibis must never ask about a goal of another subject, which cannot take the material.
    if (job.goalId && ctx.goals.goal(job.goalId)?.subject !== job.subjectId) delete job.goalId;
    const left = job.topicId;
    if (moveTo) {
      job.topicId = moveTo;
      delete job.suggestedTopic;
    }
    const tag = approved && change.topics ? text(change.topics[0], 60) : undefined;

    if (ctx.by === 'kid') {
      const event: MaterialCorrected = {
        type: 'MaterialCorrected',
        materialId: this.#file.id,
        jobId: job.id,
        subject: job.subjectId || null,
        ...(job.topicId ? { topicId: job.topicId } : {}),
      };
      this.raise(event);
    }
    return {
      approved,
      moving,
      before,
      ...(oldTopic ? { oldTopic: oldTopic.id } : {}),
      ...(moveTo ? { moveTo, ...(left ? { left } : {}) } : {}),
      ...(tag !== undefined ? { tag } : {}),
    };
  }

  withdraw(): void {
    if (this.#job) this.#job.reject();
    else this.#removed = true;
  }

  view(): MaterialView {
    return materialView(this.#file, this.#job?.state as Job | undefined);
  }
}

export const materialView = (e: MaterialFile, job: Job | undefined): MaterialView => ({
  id: e.id,
  source: e.source,
  files: e.files,
  ...(e.text ? { text: e.text } : {}),
  jobId: e.jobId,
  created: e.created,
  subject: job?.subjectId || null,
  ...(job?.topicId ? { topicId: job.topicId } : {}),
  topics: job?.topics ?? [],
  ...(job?.goalId ? { goalId: job.goalId } : {}),
  status: job?.status ?? 'failed',
  words: job?.result?.words.length ?? 0,
  tasks: job?.result?.tasks.length ?? 0,
  ...(job && isHomework(job) ? { homework: true as const } : {}),
});
