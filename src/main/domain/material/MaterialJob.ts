import { Entity } from '../Entity.ts';
import type {
  ExercisesRequested,
  JobNews,
  JobQueued,
  MaterialApproved,
  MaterialNotForGoal,
  MaterialRead,
} from './events.ts';

export type JobStatus = 'running' | 'waiting' | 'approved' | 'rejected' | 'failed';

export type JobKind = 'material' | 'exercises' | 'worksheet-check';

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
};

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

  requested(): void {
    const event: ExercisesRequested = {
      type: 'ExercisesRequested',
      ...(this.#props.topicId ? { topicId: this.#props.topicId } : {}),
      jobId: this.#props.id,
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

  startRun(): boolean {
    const p = this.#props;
    if (p.status !== 'running') return false;
    if ((p.attempts ?? 0) >= MAX_JOB_ATTEMPTS) {
      p.status = 'failed';
      p.error = TOO_MANY_ATTEMPTS;
      return false;
    }
    p.attempts = (p.attempts ?? 0) + 1;
    delete p.error;
    return true;
  }

  read(reading: JobReading<NonNullable<P['result']>>, announce: { adults: boolean } | null): boolean {
    const p = this.#props;
    if (p.status !== 'running') return false;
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

  fail(error: string): boolean {
    const p = this.#props;
    if (p.status !== 'running') return false;
    p.status = 'failed';
    p.error = error;
    return true;
  }

  checked(title?: string): boolean {
    const p = this.#props;
    if (p.status !== 'running') return false;
    p.status = 'approved';
    if (title) p.title = title;
    return true;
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
    if (!p.result) return;
    const event: MaterialApproved = {
      type: 'MaterialApproved',
      title: p.title,
      subject: p.subject,
      tasks: p.result.tasks.length,
      words: p.result.words.length,
      by,
    };
    this.raise(event);
  }

  reject(): void {
    this.#props.status = 'rejected';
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
