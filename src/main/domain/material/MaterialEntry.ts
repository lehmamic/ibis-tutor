// MaterialEntry.ts – One material: what was uploaded together (files or a text, material.json) and its job (what
// Claude found in it: subject, topic, goal, tags and status, inbox/<job>.json). One place for each fact: the entry
// only lists what was uploaded; everything else lives in the job, and view() puts the two together for the pages.
//
// The kid may correct subject, topic, tags or goal while the material waits for approval (or failed), the parents
// any time. Subject and topic come by id (one in the list) or by name (typed in: an existing one with that name,
// else a new one: made at once for approved material, on approval for waiting material, like Claude's
// suggestions). What a person chose wins over what Claude finds: reading failed material again keeps it.
// Parents take material back by withdrawing it: its job is rejected (an entry without a job just goes).
import { Entity } from '../Entity.ts';
import type { GoalBook } from '../goals/GoalBook.ts';
import { KidError } from '../KidError.ts';
import type { SubjectList } from '../subjects/SubjectList.ts';
import { SUBJECT_NAME_NEEDED } from '../subjects/SubjectList.ts';
import { cleanName, DEFAULT_TOPIC, NAME_NEEDED, sameName, TOPIC_GONE } from '../topics/Topic.ts';
import type { NewTopic, TopicBook } from '../topics/TopicBook.ts';
import type { MaterialCorrected } from './events.ts';
import type { MaterialJob } from './MaterialJob.ts';
import type { Job, MaterialEntry as MaterialView, MaterialFile } from './types.ts';

export const MATERIAL_GONE = 'Dieses Material gibt es nicht mehr. Lade die Seite neu.';
export const STILL_READING = 'Ibis liest dieses Material noch. Versuch es gleich nochmals.';

// A correction as the window or Ibis sends it (shared/contracts/inputs.ts, MaterialChange).
export type MaterialChange = {
  subject?: string;
  subjectName?: string;
  topicId?: string;
  topicName?: string;
  topics?: string[];
  goalId?: string;
};

// What the correction works with: the kid's subjects, topics and goals (other aggregates of the same command), who
// corrects, and how a new subject or topic is made.
export type CorrectionContext = {
  by: 'kid' | 'parents';
  subjects: SubjectList;
  topics: TopicBook;
  goals: GoalBook;
  palette: readonly string[];
  fresh: () => NewTopic;
};

// What the correction means outside the entry, for approved material: its words and tasks follow it (moving: to
// another subject; tag: their first tag), the subject it left (before) gives up its count, a move to another topic
// of the subject (moveTo, from left) is told like MoveMaterial, and the topic it had first (oldTopic) may go away.
export type Correction = {
  approved: boolean;
  moving: boolean;
  before: string;
  oldTopic?: string;
  moveTo?: string;
  left?: string;
  tag?: string;
};

const text = (s: unknown, n: number) =>
  String(s ?? '')
    .trim()
    .slice(0, n);

export class MaterialEntry extends Entity {
  #file: MaterialFile;
  readonly #job: MaterialJob<Job> | null;
  #removed = false;

  private constructor(kidId: string, file: MaterialFile, job: MaterialJob<Job> | null) {
    super(kidId);
    this.#file = file;
    this.#job = job;
  }

  static restore(kidId: string, file: MaterialFile, job: MaterialJob<Job> | null): MaterialEntry {
    return new MaterialEntry(kidId, file, job);
  }

  // A new upload (all its files, or a text) with its job, which was queued for Claude (MaterialJob.queue).
  static upload(kidId: string, file: MaterialFile, job: MaterialJob<Job>): MaterialEntry {
    return new MaterialEntry(kidId, file, job);
  }

  get file(): Readonly<MaterialFile> {
    return this.#file;
  }

  get job(): MaterialJob<Job> | null {
    return this.#job;
  }

  // Withdrawn without a job: the entry goes from material.json.
  get removed(): boolean {
    return this.#removed;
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
      throw new KidError('Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.');
    const approved = job.status === 'approved';

    // The subject: by id, or by name.
    let subject = change.subject !== undefined ? ctx.subjects.byId(change.subject) : undefined;
    if (change.subject !== undefined && !subject)
      throw new KidError('Dieses Fach gibt es nicht mehr. Lade die Seite neu.');
    let newSubject = ''; // a name for a subject made on approval
    if (change.subjectName !== undefined) {
      const name = text(change.subjectName, 30);
      if (!name) throw new KidError(SUBJECT_NAME_NEEDED);
      subject =
        ctx.subjects.named(name) ?? (approved ? ctx.subjects.findOrMake({ name }, true, ctx.palette) : undefined);
      if (!subject) newSubject = name;
    }

    const before = job.subjectId; // the subject the material had
    const moving = !!subject && !!before && before !== subject.id;
    const oldTopic = ctx.topics.canonical(job.topicId);
    if (subject) {
      job.subjectId = subject.id;
      job.subject = subject.name;
      delete job.suggestedSubject;
    }
    if (newSubject) {
      // waiting material: the topic goes along by its name, both are made on approval
      if (oldTopic) job.suggestedTopic = oldTopic.name;
      job.subjectId = '';
      job.subject = '';
      job.suggestedSubject = newSubject;
      delete job.topicId;
    }
    const topicChange = change.topicId !== undefined || change.topicName !== undefined;
    if (moving) {
      // Another subject: the topic goes along by its name. Approved material needs it now (its words and tasks move
      // there); waiting material gets it when it is approved. A topic chosen with it is taken instead (below).
      if (approved && topicChange) delete job.topicId;
      else if (approved)
        job.topicId = ctx.topics.findOrAdd(subject!.id, oldTopic?.name || DEFAULT_TOPIC, 'material', ctx.fresh()).id;
      else {
        delete job.topicId;
        if (oldTopic) job.suggestedTopic = oldTopic.name;
      }
    }

    // The topic: by id, or by name. Approved material moves there with its words and tasks (outside).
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
    // Only the subject chosen: a topic carried along by its name is a suggestion again, so reading it again finds the
    // topic in the new subject (an earlier chosen topic belonged to the old subject).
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
    // The goal belongs to the material's subject: after a move to another subject a goal of the old one falls away
    // (as for files uploaded together), so Ibis never asks about a goal that cannot take it.
    if (job.goalId && ctx.goals.goal(job.goalId)?.subject !== job.subjectId) delete job.goalId;
    // Approved material that moves to another topic of the subject: the job goes there now.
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

  // Parents take the material back: its job is rejected. Material whose job file is gone (it shows as failed) has
  // nothing to mark: the entry goes.
  withdraw(): void {
    if (this.#job) this.#job.reject();
    else this.#removed = true;
  }

  // The entry with what its job knows. An entry whose job file is gone (deleted by hand) shows as failed.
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
});
