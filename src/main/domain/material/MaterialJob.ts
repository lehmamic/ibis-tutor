// MaterialJob.ts – A job that waits for a decision (material Claude read, or new exercises): the parents approve or
// reject it, and adults approve their own. Only a waiting job is decided, and only once. Approved, it always has a
// subject and a topic; it tells Ibis what can be practised now.
import { Entity } from '../Entity.ts';
import type { ExercisesRequested, JobNews, JobQueued, MaterialApproved, MaterialNotForGoal } from './events.ts';

export type JobStatus = 'running' | 'waiting' | 'approved' | 'rejected' | 'failed';

export type JobProps = {
  id: string;
  status: JobStatus;
  title: string;
  subjectId: string;
  subject: string;
  topicId?: string;
  suggestedTopic?: string;
  goalId?: string;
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

  // A new job, on disk before Claude starts (a crash leaves it "running" and the next start resumes it).
  static queue<P extends JobProps>(kidId: string, props: P, news: JobNews): MaterialJob<P> {
    const job = new MaterialJob(kidId, { ...props, status: 'running' });
    job.#queued(news);
    return job;
  }

  // «Nochmals versuchen»: only a failed job starts again, with its attempts counted from zero. False: nothing to do.
  retry(news: JobNews): boolean {
    const p = this.#props as P & { attempts?: number; error?: string };
    if (p.status !== 'failed') return false;
    p.attempts = 0;
    p.status = 'running';
    delete p.error;
    this.#queued(news);
    return true;
  }

  // The kid asked for new exercises on a topic: Ibis hears about it.
  requested(): void {
    const event: ExercisesRequested = {
      type: 'ExercisesRequested',
      ...(this.#props.topicId ? { topicId: this.#props.topicId } : {}),
      jobId: this.#props.id,
    };
    this.raise(event);
  }

  // For the material entry the job belongs to: it corrects subject, topic, tags and goal (MaterialEntry.correct).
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

  get isWaiting(): boolean {
    return this.#props.status === 'waiting';
  }

  // Material without a fitting subject gets one from the parents (or the adults' approval).
  giveSubject(subjectId: string, name: string): void {
    this.#props.subjectId = subjectId;
    this.#props.subject = name;
  }

  // The topic it goes to: the name it suggested is not needed any more.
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

  // Nothing is linked by itself (the kid decides what a goal is about): Ibis hears it and can ask the kid.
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
