// practice.ts – In-memory stand-ins for what the practice and job use cases need: running practices (with a "file"
// per kid and kind, for the crash), the practice record, the progress, the job inbox and its content, and worlds
// wired like the composition root.
import type { IAppMode } from "../../src/main/application/abstractions/IAppMode.ts";
import type { IJobContent } from "../../src/main/application/abstractions/IJobContent.ts";
import type { IJobRepository } from "../../src/main/application/abstractions/IJobRepository.ts";
import type { IPracticeRecord, PracticeContent } from "../../src/main/application/abstractions/IPracticeRecord.ts";
import type { IRunningPractices } from "../../src/main/application/abstractions/IRunningPractices.ts";
import type { JobDeps } from "../../src/main/application/jobs/JobDeps.ts";
import type { PracticeDeps } from "../../src/main/application/practice/PracticeDeps.ts";
import type { DomainEvent } from "../../src/main/domain/DomainEvent.ts";
import { MaterialJob } from "../../src/main/domain/material/MaterialJob.ts";
import { Practice } from "../../src/main/domain/practice/Practice.ts";
import type { PracticeKind, PracticeSession, PracticeState } from "../../src/main/domain/practice/types.ts";
import type { Cards } from "../../src/main/domain/progress/flashcards.ts";
import { Progress, type ProgressProps } from "../../src/main/domain/progress/Progress.ts";
import { AggregateSessions } from "../../src/main/infrastructure/persistence/AggregateSessions.ts";
import type { Job } from "../../src/shared/views/material.ts";
import type { Subject } from "../../src/shared/views/kids.ts";
import { createMediator, register } from "../../src/main/application/behaviors/createMediator.ts";
import { standardBehaviors } from "../../src/main/application/behaviors/index.ts";
import { ApproveJobCommand, ApproveJobCommandHandler } from "../../src/main/application/jobs/commands/ApproveJob.ts";
import { DecideJobCommand, DecideJobCommandHandler } from "../../src/main/application/jobs/commands/DecideJob.ts";
import { FinishPracticeCommand, FinishPracticeCommandHandler } from "../../src/main/application/practice/commands/FinishPractice.ts";
import { NextTaskCommand, NextTaskCommandHandler } from "../../src/main/application/practice/commands/NextTask.ts";
import { StartPracticeCommand, StartPracticeCommandHandler } from "../../src/main/application/practice/commands/StartPractice.ts";
import { SubmitAnswerCommand, SubmitAnswerCommandHandler } from "../../src/main/application/practice/commands/SubmitAnswer.ts";
import { FakeLocks, RecordingEventLog } from "./goals.ts";
import { InMemorySubjectRepository, subject } from "./subjects.ts";
import { topicDeps } from "./topics.ts";

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export class InMemoryRunningPractices implements IRunningPractices {
  readonly memory = new Map<string, Practice>();
  // The crash copies, like tutor/alone.json and tutor/current.json.
  readonly files = new Map<string, PracticeState>();
  readonly #touched = new Map<string, Set<Practice>>();

  #key = (kidId: string, kind: PracticeKind) => `${kidId}/${kind}`;

  begin(kidId: string): void {
    this.#touched.set(kidId, new Set());
  }

  async load(kidId: string, kind: PracticeKind): Promise<Practice | null> {
    const key = this.#key(kidId, kind);
    const file = this.files.get(key);
    const practice = this.memory.get(key) ?? (file ? Practice.restore(kidId, { ...copy(file), kind }) : null);
    if (!practice) return null;
    this.memory.set(key, practice);
    this.#touched.get(kidId)?.add(practice);
    return practice;
  }

  start(practice: Practice): void {
    this.memory.set(this.#key(practice.id, practice.info.kind), practice);
    this.#touched.get(practice.id)?.add(practice);
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#touched.get(kidId) ?? [])].flatMap((p) => p.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const p of this.#touched.get(kidId) ?? []) {
      const key = this.#key(p.id, p.info.kind);
      if (p.isDone) { this.memory.delete(key); this.files.delete(key); } else this.files.set(key, copy(p.toState()));
    }
  }

  end(kidId: string): void {
    this.#touched.delete(kidId);
  }

  // The app stopped: only the files are left.
  crash(): void {
    this.memory.clear();
  }
}

export class InMemoryPracticeRecord implements IPracticeRecord {
  content: PracticeContent = { subjects: [], tasks: [], words: [], cards: {} };
  readonly sessions: PracticeSession[] = [];

  async read(): Promise<PracticeContent> {
    return copy(this.content);
  }

  async saveSession(_kidId: string, session: PracticeSession): Promise<string> {
    this.sessions.push(copy(session));
    return `session-${this.sessions.length}.json`;
  }

  async writeCards(_kidId: string, cards: Cards): Promise<void> {
    this.content.cards = copy(cards);
  }

}

export const progressProps = (over: Partial<ProgressProps> = {}): ProgressProps => ({ stars: 0, streak: 0, lastDay: null, badges: [], ...over });

export class InMemoryProgressRepository extends AggregateSessions<{ profile: ProgressProps }, Progress<ProgressProps>> {
  profile: ProgressProps = progressProps();
  protected readonly fileNames: readonly "profile"[] = ["profile"];

  protected async readFiles(): Promise<{ profile: ProgressProps }> {
    return { profile: copy(this.profile) };
  }

  protected async writeFile(_kidId: string, _name: "profile", content: ProgressProps): Promise<void> {
    this.profile = copy(content);
  }

  protected restore(kidId: string, files: { profile: ProgressProps }): Progress<ProgressProps> {
    return Progress.restore(kidId, files.profile);
  }
}

export function practiceWorld(options: Parameters<typeof topicDeps>[0] = {}) {
  const world = topicDeps(options);
  const practices = new InMemoryRunningPractices();
  const record = new InMemoryPracticeRecord();
  const progress = new InMemoryProgressRepository();
  // The practice record reads the same subjects the repository writes (subjects.json).
  const subjects = new InMemorySubjectRepository({
    get: () => record.content.subjects as Subject[],
    set: (list) => { record.content.subjects = list; },
  });
  subjects.subjects = [subject("fr", "Französisch")];
  const practiceDeps: PracticeDeps = { practices, record, progress, goals: world.goals, topics: world.topics, subjects, clock: world.deps.clock };
  const jobContent = new InMemoryJobContent();
  const jobs = new InMemoryJobRepository(jobContent);
  const mode = { adults: false, adultProfile: "" };
  const appMode: IAppMode = {
    isAdults: () => mode.adults,
    isAdultProfile: (kidId) => mode.adults && kidId === mode.adultProfile,
    hiddenFromList: (kidId) => mode.adults && kidId === mode.adultProfile,
    adultProfileId: async () => mode.adultProfile,
    knownAdultProfile: async () => mode.adultProfile || null,
  };
  const jobDeps: JobDeps = { jobs, content: jobContent, subjects, topics: world.topics, topicContent: world.content, goals: world.goals, mode: appMode, clock: world.deps.clock, ids: world.deps.ids };
  return { ...world, practices, record, progress, subjects, practiceDeps, jobs, jobContent, mode, jobDeps };
}

export class InMemoryJobRepository implements IJobRepository {
  readonly files = new Map<string, Job>();
  readonly #content: Pick<IJobContent, "addToPractice">;
  readonly #loaded = new Map<string, MaterialJob<Job>[]>();
  readonly #staged = new Map<string, MaterialJob<Job>[]>();

  constructor(content: Pick<IJobContent, "addToPractice">) {
    this.#content = content;
  }

  begin(kidId: string): void {
    this.#loaded.set(kidId, []);
    this.#staged.set(kidId, []);
  }

  async load(kidId: string, jobId: string): Promise<MaterialJob<Job> | null> {
    const file = this.files.get(jobId);
    if (!file) return null;
    const job = MaterialJob.restore(kidId, copy(file));
    this.#loaded.get(kidId)?.push(job);
    return job;
  }

  async save(job: MaterialJob<Job>): Promise<void> {
    const staged = this.#staged.get(job.id);
    if (!staged) throw new Error("A job is saved only inside a command");
    if (!staged.includes(job)) staged.push(job);
  }

  add(job: MaterialJob<Job>): void {
    const staged = this.#staged.get(job.id);
    if (!staged) throw new Error("A job is added only inside a command");
    this.#loaded.get(job.id)?.push(job);
    staged.push(job);
  }

  #next = 100;
  nextId(): string {
    return `job-${++this.#next}`;
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return (this.#loaded.get(kidId) ?? []).flatMap((j) => j.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const job of this.#staged.get(kidId) ?? []) {
      if (job.state.status === "approved" && job.state.result) await this.#content.addToPractice(kidId, job.state);
      this.files.set(job.state.id, copy(job.state));
    }
  }

  end(kidId: string): void {
    this.#loaded.delete(kidId);
    this.#staged.delete(kidId);
  }
}

export class InMemoryJobContent implements IJobContent {
  kids = new Set(["kim"]);
  // How often each job's words and tasks were added.
  readonly added: string[] = [];

  async kidExists(kidId: string): Promise<boolean> {
    return this.kids.has(kidId);
  }

  async inPractice(_kidId: string, job: Readonly<Job>): Promise<boolean> {
    return this.added.includes(job.id);
  }

  async addToPractice(_kidId: string, job: Readonly<Job>): Promise<void> {
    if (!this.added.includes(job.id)) this.added.push(job.id);
  }
}

// A job Claude has read: it waits for the parents.
export const waitingJob = (id: string, over: Partial<Job> = {}): Job => ({
  id, kind: "material", file: "", subjectId: "fr", subject: "Französisch", title: "Unité 2", status: "waiting", created: "2026-12-07T08:00:00.000Z",
  result: { summary: "", kind: "textbook", words: [{ question: "die Mutter", answer: "la mère" }], stumblingBlocks: [], goals: [],
    tasks: [{ topic: "Familie", level: 1, kind: "word", question: ["die Mutter"], solutions: ["la mère"], explain: "", hint: "" }] },
  ...over,
} as Job);

// A mediator with the practice and job commands, wired like the composition root.
export function practiceMediator(options: Parameters<typeof topicDeps>[0] = {}) {
  const w = practiceWorld(options);
  const events = new RecordingEventLog();
  const mediator = createMediator(
    [
      register(StartPracticeCommand, new StartPracticeCommandHandler(w.practiceDeps)),
      register(SubmitAnswerCommand, new SubmitAnswerCommandHandler(w.practiceDeps)),
      register(NextTaskCommand, new NextTaskCommandHandler(w.practiceDeps)),
      register(FinishPracticeCommand, new FinishPracticeCommandHandler(w.practiceDeps)),
      register(DecideJobCommand, new DecideJobCommandHandler(w.jobDeps)),
      register(ApproveJobCommand, new ApproveJobCommandHandler(w.jobDeps)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [w.subjects, w.topics, w.goals, w.progress, w.jobs, w.practices],
      events,
      eventHandlers: w.eventHandlers,
    }),
  );
  const raised = () => events.written.flatMap((e) => e.events);
  return { ...w, mediator, events, raised };
}
