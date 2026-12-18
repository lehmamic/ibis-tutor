import { Entity } from '../Entity.ts';
import type { JobLesson, JobReference, LessonDraft, ReferenceDraft } from '../lessons/types.ts';
import type { RepresentationApproved, RepresentationMismatchReported } from '../representations/events.ts';
import type {
  ExercisesRequested,
  HomeworkApproved,
  HomeworkRead,
  JobNews,
  JobQueued,
  MaterialApproved,
  MaterialNotForGoal,
  MaterialRead,
  SourceApproved,
  SourceRejected,
  SourcesFound,
} from './events.ts';
import { isHomework } from './homework.ts';
import { jobActions } from './jobActions.ts';
import { closeRun, freshRun, type JobActivity, nextProgress } from './jobProgress.ts';
import type {
  HomeworkReading,
  JobHomework,
  JobKind,
  JobOutcome,
  JobRun,
  JobStatus,
  JobTiming,
  WebFind,
} from './types.ts';

export type { JobKind } from './types.ts';

export type JobPlace = {
  subjectId: string;
  subject: string;
  suggestedSubject?: string;
  topics: string[];
  goalId?: string;
  topicId?: string;
  suggestedTopic?: string;
};

export type JobReading<R> = { title?: string; result: R; place?: JobPlace };

// Why a limit: resumeJobs() restarts interrupted jobs, and a job that crashes the app must not do that forever.
export const MAX_JOB_ATTEMPTS = 3;
export const TOO_MANY_ATTEMPTS = 'Das hat mehrmals nicht geklappt. Versuch es später nochmals.';
export const CANCELLED = 'Abgebrochen.';

const OPTIONAL_PLACE = ['suggestedSubject', 'goalId', 'topicId', 'suggestedTopic'] as const;

export type JobProps = {
  id: string;
  status: JobStatus;
  title: string;
  subjectId: string;
  subject: string;
  topicId?: string;
  suggestedTopic?: string;
  goalId?: string;
  suggestedSubject?: string;
  topics?: string[];
  kind?: JobKind;
  file?: string;
  text?: string;
  attempts?: number;
  error?: string;
  result?: { tasks: unknown[]; words: unknown[]; stumblingBlocks: string[] };
  run?: JobRun;
  timing?: JobTiming;
  materialId?: string;
  find?: WebFind;
  found?: number;
  lesson?: JobLesson;
  reference?: JobReference;
  homework?: JobHomework;
};

type JobResultWithFiles = NonNullable<JobProps['result']> & { files?: unknown[]; mistakes?: unknown[] };

export class MaterialJob<P extends JobProps = JobProps> extends Entity {
  readonly #props: P;

  private constructor(kidId: string, props: P) {
    super(kidId);
    this.#props = props;
  }

  static restore<P extends JobProps>(kidId: string, props: P): MaterialJob<P> {
    return new MaterialJob(kidId, props);
  }

  // Why on disk first: a crash leaves the job "running", and the next start resumes it.
  static queue<P extends JobProps>(kidId: string, props: P, news: JobNews): MaterialJob<P> {
    const job = new MaterialJob(kidId, { ...props, status: 'running' });
    job.#queued(news);
    return job;
  }

  retry(news: JobNews): boolean {
    const p = this.#props;
    if (p.status !== 'failed') return false;
    p.attempts = 0;
    p.status = 'running';
    delete p.error;
    this.#queued(news);
    return true;
  }

  // Why the whole batch again: one upload is one material, and Claude reads its files together for one answer.
  // Why the homework reading stays: it guards the open homework until homeworkRead replaces it.
  reread(news: JobNews): boolean {
    const p = this.#props;
    if (p.status !== 'waiting' && p.status !== 'failed') return false;
    p.attempts = 0;
    p.status = 'running';
    delete p.error;
    delete p.result;
    delete p.run;
    this.#queued(news);
    return true;
  }

  dropFile(file: string): void {
    const other = (item: unknown) => (item as { file?: string }).file !== file;
    const reading = this.#props.homework?.reading;
    if (reading) {
      reading.tasks = reading.tasks.filter(other);
      if (reading.files) reading.files = reading.files.filter(other);
    }
    const result = this.#props.result as JobResultWithFiles | undefined;
    if (!result) return;
    result.words = result.words.filter(other);
    result.tasks = result.tasks.filter(other);
    if (result.files) result.files = result.files.filter(other);
    if (result.mistakes) result.mistakes = result.mistakes.filter(other);
    if (!result.mistakes?.length) delete result.mistakes;
  }

  requested(): void {
    const event: ExercisesRequested = {
      type: 'ExercisesRequested',
      ...(this.#props.topicId ? { topicId: this.#props.topicId } : {}),
      jobId: this.#props.id,
    };
    this.raise(event);
  }

  mismatchReported(taskId: string, by: RepresentationMismatchReported['by'], photo: boolean): void {
    const event: RepresentationMismatchReported = {
      type: 'RepresentationMismatchReported',
      taskId,
      jobId: this.#props.id,
      by,
      photo,
    };
    this.raise(event);
  }

  templatesApproved(templates: { id: string; version: number }[], upgraded: number): void {
    if (!templates.length) return;
    const event: RepresentationApproved = {
      type: 'RepresentationApproved',
      jobId: this.#props.id,
      templates,
      upgraded,
    };
    this.raise(event);
  }

  get props(): P {
    return this.#props;
  }

  #queued(news: JobNews): void {
    const event: JobQueued = { type: 'JobQueued', jobId: this.#props.id, news };
    this.raise(event);
  }

  get state(): Readonly<P> {
    return this.#props;
  }

  // Why the fallback: jobs from older versions have no kind.
  get kind(): JobKind {
    const p = this.#props;
    return p.kind ?? (p.file || p.text ? 'material' : 'exercises');
  }

  get isRunning(): boolean {
    return this.#props.status === 'running';
  }

  // Why the run is kept: a run left on disk means the app stopped during it, so the new run says it was resumed.
  startRun(now: string): boolean {
    const p = this.#props;
    if (p.status !== 'running') return false;
    if ((p.attempts ?? 0) >= MAX_JOB_ATTEMPTS) {
      p.status = 'failed';
      p.error = TOO_MANY_ATTEMPTS;
      delete p.run;
      return false;
    }
    p.attempts = (p.attempts ?? 0) + 1;
    delete p.error;
    p.run = freshRun(now, p.run);
    return true;
  }

  progress(activity: JobActivity, now: string): boolean {
    const p = this.#props;
    if (p.status !== 'running' || !p.run) return false;
    const next = nextProgress(this.kind, p.run, activity, now);
    if (!next) return false;
    p.run = next;
    return true;
  }

  #close(outcome: JobOutcome, now: string): void {
    const p = this.#props;
    if (p.run) p.timing = closeRun(this.kind, p.run, outcome, p.attempts ?? 1, now);
    delete p.run;
  }

  read(reading: JobReading<NonNullable<P['result']>>, announce: { adults: boolean } | null, now: string): boolean {
    const p = this.#props;
    if (p.status !== 'running') return false;
    this.#close('read', now);
    p.status = 'waiting';
    if (reading.title) p.title = reading.title;
    p.result = reading.result;
    if (reading.place) this.#settle(reading.place);
    if (this.kind === 'material' && announce) {
      const event: MaterialRead = {
        type: 'MaterialRead',
        title: p.title,
        subject: p.subject,
        topics: p.topics ?? [],
        tasks: reading.result.tasks.length,
        adults: announce.adults,
      };
      this.raise(event);
    }
    return true;
  }

  // Why told before the approval: the kid needs help with today's homework, and the reading holds no solutions.
  homeworkRead(read: { title?: string; reading: HomeworkReading; place: JobPlace }, now: string): boolean {
    const p = this.#props;
    if (p.status !== 'running' || !isHomework(p)) return false;
    this.#close('read', now);
    p.status = 'waiting';
    if (read.title) p.title = read.title;
    p.homework = { ...p.homework, reading: read.reading };
    this.#settle(read.place);
    const event: HomeworkRead = {
      type: 'HomeworkRead',
      jobId: p.id,
      title: p.title,
      tasks: read.reading.tasks.length,
      unsure: read.reading.tasks.filter((t) => t.reading === 'unsure').length,
      ...(p.homework.ask ? { ask: p.homework.ask } : {}),
    };
    this.raise(event);
    return true;
  }

  fail(error: string, now: string): boolean {
    return this.#stop(error, 'failed', now);
  }

  cancel(now: string): boolean {
    if (!jobActions(this.#props, false).cancel) return false;
    return this.#stop(CANCELLED, 'cancelled', now);
  }

  #stop(error: string, outcome: JobOutcome, now: string): boolean {
    const p = this.#props;
    if (p.status !== 'running') return false;
    this.#close(outcome, now);
    p.status = 'failed';
    p.error = error;
    return true;
  }

  checked(now: string, title?: string): boolean {
    const p = this.#props;
    if (p.status !== 'running') return false;
    this.#close('checked', now);
    p.status = 'approved';
    if (title) p.title = title;
    return true;
  }

  // Why done and not waiting: the search itself is never approved; each find waits on its own.
  found(count: number, byParents: boolean, now: string): boolean {
    const p = this.#props;
    if (p.status !== 'running' || this.kind !== 'source-search') return false;
    this.#close('read', now);
    p.status = 'approved';
    p.found = count;
    const event: SourcesFound = {
      type: 'SourcesFound',
      jobId: p.id,
      subject: p.subjectId,
      ...(p.topicId ? { topicId: p.topicId } : {}),
      count,
      byParents,
    };
    this.raise(event);
    return true;
  }

  lessonDrafted(draft: LessonDraft, now: string): boolean {
    const p = this.#props;
    if (p.status !== 'running' || this.kind !== 'lesson' || !p.lesson) return false;
    this.#close('read', now);
    p.status = 'waiting';
    p.title = draft.title;
    p.lesson.draft = draft;
    return true;
  }

  // Why noticed false: a lesson the app showed directly stays in the parents' inbox «zur Kenntnis».
  lessonApproved(lessonId: string, noticed: boolean): void {
    const lesson = this.#props.lesson;
    if (!lesson) return;
    lesson.lessonId = lessonId;
    lesson.noticed = noticed;
  }

  referenceDrafted(draft: ReferenceDraft, now: string): boolean {
    const p = this.#props;
    if (p.status !== 'running' || this.kind !== 'reference' || !p.reference) return false;
    this.#close('read', now);
    p.status = 'waiting';
    p.title = draft.title;
    p.reference.draft = draft;
    return true;
  }

  // Why noticed false: a sheet version the app showed directly stays in the parents' inbox «zur Kenntnis».
  referenceApproved(referenceId: string, noticed: boolean): void {
    const reference = this.#props.reference;
    if (!reference) return;
    reference.referenceId = referenceId;
    reference.noticed = noticed;
  }

  notice(): boolean {
    const shown =
      this.kind === 'lesson' ? this.#props.lesson : this.kind === 'reference' ? this.#props.reference : null;
    if (!shown || shown.noticed !== false) return false;
    shown.noticed = true;
    return true;
  }

  allowKid(mayOpen: boolean): void {
    const find = this.#props.find;
    if (find) find.kidMayOpen = mayOpen;
  }

  followTopic(topic: { id: string; subject: string } | undefined): void {
    const p = this.#props;
    if (!p.topicId) return;
    if (topic && topic.subject === p.subjectId) p.topicId = topic.id;
    // Why not for exercises: they are always for one topic, so a retry must fail instead of covering the whole subject.
    else if (this.kind !== 'exercises') delete p.topicId;
  }

  #settle(place: JobPlace): void {
    const p = this.#props;
    p.subjectId = place.subjectId;
    p.subject = place.subject;
    p.topics = place.topics;
    for (const key of OPTIONAL_PLACE) {
      const value = place[key];
      if (value) p[key] = value;
      else delete p[key];
    }
  }

  get isWaiting(): boolean {
    return this.#props.status === 'waiting';
  }

  giveSubject(subjectId: string, name: string): void {
    this.#props.subjectId = subjectId;
    this.#props.subject = name;
  }

  settleTopic(topicId: string): void {
    this.#props.topicId = topicId;
    delete this.#props.suggestedTopic;
  }

  approve(by: MaterialApproved['by']): void {
    const p = this.#props;
    p.status = 'approved';
    if (this.kind === 'source') return this.#sourceApproved(by);
    if (isHomework(p)) return this.#homeworkApproved(by);
    if (!p.result || this.kind === 'representation') return;
    const event: MaterialApproved = {
      type: 'MaterialApproved',
      title: p.title,
      subject: p.subject,
      ...(p.topicId ? { topicId: p.topicId } : {}),
      tasks: p.result.tasks.length,
      words: p.result.words.length,
      by,
    };
    this.raise(event);
  }

  #homeworkApproved(by: HomeworkApproved['by']): void {
    const p = this.#props;
    const event: HomeworkApproved = {
      type: 'HomeworkApproved',
      jobId: p.id,
      title: p.title,
      subject: p.subjectId,
      ...(p.topicId ? { topicId: p.topicId } : {}),
      by,
    };
    this.raise(event);
  }

  #sourceApproved(by: SourceApproved['by']): void {
    const p = this.#props;
    if (!p.materialId) return;
    const event: SourceApproved = {
      type: 'SourceApproved',
      materialId: p.materialId,
      title: p.find?.title ?? p.title,
      subject: p.subjectId,
      ...(p.topicId ? { topicId: p.topicId } : {}),
      by,
    };
    this.raise(event);
  }

  reject(): void {
    const p = this.#props;
    const decided = p.status === 'waiting' && this.kind === 'source';
    p.status = 'rejected';
    if (!decided) return;
    const event: SourceRejected = {
      type: 'SourceRejected',
      subject: p.subjectId,
      ...(p.topicId ? { topicId: p.topicId } : {}),
    };
    this.raise(event);
  }

  // Why nothing is linked by itself: the kid decides what a goal is about; Ibis hears it and can ask.
  notForGoal(goalId: string, topic: { id: string; name: string }): void {
    const event: MaterialNotForGoal = {
      type: 'MaterialNotForGoal',
      goalId,
      topicId: topic.id,
      topicName: topic.name,
      title: this.#props.title,
    };
    this.raise(event);
  }
}
