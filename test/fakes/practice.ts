import type { IAppMode } from '../../src/main/application/abstractions/IAppMode.ts';
import type { IPracticeRecord, PracticeContent } from '../../src/main/application/abstractions/IPracticeRecord.ts';
import type { IRunningPractices } from '../../src/main/application/abstractions/IRunningPractices.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { ApproveJobCommand, ApproveJobCommandHandler } from '../../src/main/application/jobs/commands/ApproveJob.ts';
import { CancelJobCommand, CancelJobCommandHandler } from '../../src/main/application/jobs/commands/CancelJob.ts';
import { DecideJobCommand, DecideJobCommandHandler } from '../../src/main/application/jobs/commands/DecideJob.ts';
import { FailJobCommand, FailJobCommandHandler } from '../../src/main/application/jobs/commands/FailJob.ts';
import {
  FinishCheckJobCommand,
  FinishCheckJobCommandHandler,
} from '../../src/main/application/jobs/commands/FinishCheckJob.ts';
import {
  RecordHomeworkReadingCommand,
  RecordHomeworkReadingCommandHandler,
} from '../../src/main/application/jobs/commands/RecordHomeworkReading.ts';
import {
  RecordJobProgressCommand,
  RecordJobProgressCommandHandler,
} from '../../src/main/application/jobs/commands/RecordJobProgress.ts';
import {
  RecordJobResultCommand,
  RecordJobResultCommandHandler,
} from '../../src/main/application/jobs/commands/RecordJobResult.ts';
import { StartJobRunCommand, StartJobRunCommandHandler } from '../../src/main/application/jobs/commands/StartJobRun.ts';
import type { JobDeps } from '../../src/main/application/jobs/JobDeps.ts';
import {
  GetExercisesPromptQuery,
  GetExercisesPromptQueryHandler,
} from '../../src/main/application/jobs/queries/GetExercisesPrompt.ts';
import {
  GetMaterialPromptQuery,
  GetMaterialPromptQueryHandler,
} from '../../src/main/application/jobs/queries/GetMaterialPrompt.ts';
import { ListOpenJobsQuery, ListOpenJobsQueryHandler } from '../../src/main/application/jobs/queries/ListOpenJobs.ts';
import {
  FinishPracticeCommand,
  FinishPracticeCommandHandler,
} from '../../src/main/application/practice/commands/FinishPractice.ts';
import { ListenCommand, ListenCommandHandler } from '../../src/main/application/practice/commands/Listen.ts';
import { NextTaskCommand, NextTaskCommandHandler } from '../../src/main/application/practice/commands/NextTask.ts';
import {
  StartPracticeCommand,
  StartPracticeCommandHandler,
} from '../../src/main/application/practice/commands/StartPractice.ts';
import {
  SubmitAnswerCommand,
  SubmitAnswerCommandHandler,
} from '../../src/main/application/practice/commands/SubmitAnswer.ts';
import type { PracticeDeps } from '../../src/main/application/practice/PracticeDeps.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import type { Profile, Session } from '../../src/main/domain/kids/types.ts';
import { LessonBook } from '../../src/main/domain/lessons/LessonBook.ts';
import { ReferenceBook } from '../../src/main/domain/lessons/ReferenceBook.ts';
import type { LessonsFile, ReferencesFile } from '../../src/main/domain/lessons/types.ts';
import { Practice } from '../../src/main/domain/practice/Practice.ts';
import type { PracticeKind, PracticeState } from '../../src/main/domain/practice/types.ts';
import type { PracticeTask } from '../../src/main/domain/practice/types.ts';
import { Progress, type ProgressProps } from '../../src/main/domain/progress/Progress.ts';
import { SelfRatings } from '../../src/main/domain/topics/SelfRatings.ts';
import type { SelfRatingFile } from '../../src/main/domain/topics/types.ts';
import { AggregateSessions } from '../../src/main/infrastructure/persistence/AggregateSessions.ts';
import { addDays } from '../../src/shared/contracts/dates.ts';
import type { Subject } from '../../src/shared/views/kids.ts';
import type { Job } from '../../src/shared/views/material.ts';
import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from './goals.ts';
import { TODAY } from './goals.ts';
import { InMemoryProfileRepository } from './kids.ts';
import { InMemoryMaterialStore } from './materials.ts';
import { testMethods } from './methods.ts';
import { FakeFigureImages, InMemoryRepresentationLibrary } from './representations.ts';
import { InMemoryLearningStateRepository, InMemorySessionRepository } from './sessions.ts';
import { InMemorySubjectRepository, subject } from './subjects.ts';
import { topicDeps } from './topics.ts';
import { topic } from './topics.ts';
import { InMemoryOneFile, workspaceRepositories } from './workspace.ts';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export class InMemoryRunningPractices implements IRunningPractices {
  readonly memory = new Map<string, Practice>();
  readonly files = new Map<string, PracticeState>();
  readonly #touched = new Map<string, Set<Practice>>();
  readonly #committed = new Set<string>();

  #key = (kidId: string, kind: PracticeKind) => `${kidId}/${kind}`;

  begin(kidId: string): void {
    this.#touched.set(kidId, new Set());
    this.#committed.delete(kidId);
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

  async peek(kidId: string, kind: PracticeKind): Promise<Practice | null> {
    const key = this.#key(kidId, kind);
    const file = this.files.get(key);
    return this.memory.get(key) ?? (file ? Practice.restore(kidId, { ...copy(file), kind }) : null);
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
      if (p.isDone) {
        this.memory.delete(key);
        this.files.delete(key);
      } else this.files.set(key, copy(p.toState()));
    }
    this.#committed.add(kidId);
  }

  end(kidId: string): void {
    const touched = this.#touched.get(kidId) ?? new Set();
    if (!this.#committed.delete(kidId))
      for (const [key, practice] of this.memory) if (touched.has(practice)) this.memory.delete(key);
    this.#touched.delete(kidId);
  }

  saveAsIs(practice: Practice): void {
    const key = this.#key(practice.id, practice.info.kind);
    this.memory.set(key, practice);
    this.files.set(key, copy(practice.toState()));
  }

  crash(): void {
    this.memory.clear();
  }
}

export class InMemoryPracticeRecord implements IPracticeRecord {
  content: PracticeContent = { subjects: [], tasks: [], words: [], states: {} };
  readonly sessions: Session[] = [];

  async read(): Promise<PracticeContent> {
    return copy(this.content);
  }

  async recentSessions(_kidId: string, count: number): Promise<Session[]> {
    return copy(this.sessions).reverse().slice(0, count) as Session[];
  }
}

export const progressProps = (over: Partial<ProgressProps> = {}): ProgressProps => ({
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  ...over,
});

export class InMemoryProgressRepository extends AggregateSessions<{ profile: ProgressProps }, Progress<ProgressProps>> {
  profile: ProgressProps = progressProps();
  protected readonly fileNames: readonly 'profile'[] = ['profile'];

  protected async readFiles(): Promise<{ profile: ProgressProps }> {
    return { profile: copy(this.profile) };
  }

  protected async writeFile(_kidId: string, _name: 'profile', content: ProgressProps): Promise<void> {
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
  const sessions = new InMemorySessionRepository(record.sessions);
  const learning = new InMemoryLearningStateRepository({
    get: () => record.content.states,
    set: (states) => {
      record.content.states = states;
    },
  });
  const progress = new InMemoryProgressRepository();
  const subjects = new InMemorySubjectRepository({
    get: () => record.content.subjects as Subject[],
    set: (list) => {
      record.content.subjects = list;
    },
  });
  subjects.subjects = [subject('fr', 'Französisch')];
  const clockStart = Date.parse(`${TODAY}T10:00:00.000Z`);
  let ticks = 0;
  const clock = {
    today: world.deps.clock.today,
    now: () => new Date(clockStart + ticks++ * 1000).toISOString(),
  };
  const workspace = { ...workspaceRepositories(), notes: world.notes };
  const ratings = new InMemoryOneFile('ratings', SelfRatings.restore, (): SelfRatingFile => ({}));
  const lessons = new InMemoryOneFile('lessons', LessonBook.restore, (): LessonsFile => []);
  const references = new InMemoryOneFile('references', ReferenceBook.restore, (): ReferencesFile => []);
  const practiceDeps: PracticeDeps = {
    practices,
    record,
    sessions,
    learning,
    methods: testMethods,
    progress,
    goals: world.goals,
    topics: world.topics,
    subjects,
    ratings,
    records: workspace.records,
    notes: workspace.notes,
    missions: workspace.missions,
    materials: world.content.materials,
    jobs: world.content.jobRepository,
    planSettings: world.deps.planSettings,
    clock,
  };
  const jobs = world.content.jobRepository;
  const profiles = new InMemoryProfileRepository();
  const kids = new Set(['kim']);
  const mode: { adults: boolean; adultProfile: string; lessonApproval: 'review' | 'direct' } = {
    adults: false,
    adultProfile: '',
    lessonApproval: 'review',
  };
  const appMode: IAppMode = {
    isAdults: () => mode.adults,
    isAdultProfile: (kidId) => mode.adults && kidId === mode.adultProfile,
    hiddenFromList: (kidId) => mode.adults && kidId === mode.adultProfile,
    adultProfileId: async () => mode.adultProfile,
    knownAdultProfile: async () => mode.adultProfile || null,
  };
  const cancelled: string[] = [];
  const library = new InMemoryRepresentationLibrary();
  const images = new FakeFigureImages();
  const material = new InMemoryMaterialStore();
  const sourceNotes = workspaceRepositories().sources;
  const jobDeps: JobDeps = {
    kids: {
      exists: async (kidId) => kids.has(kidId),
      list: async () => [...kids].map((id) => ({ id, name: id }) as unknown as Profile),
    },
    jobs,
    running: { cancel: (_kidId, jobId) => cancelled.push(jobId) },
    content: world.content.repository,
    worksheets: world.content.worksheets,
    practices,
    subjects,
    topics: world.topics,
    goals: world.goals,
    materials: world.content.materials,
    material,
    library,
    images,
    profiles,
    sessions,
    learning,
    methods: practiceDeps.methods,
    notes: workspace.notes,
    sources: sourceNotes,
    lessons,
    references,
    settings: { lessonApproval: () => mode.lessonApproval },
    mode: appMode,
    clock: world.deps.clock,
    ids: world.deps.ids,
  };
  return {
    ...world,
    practices,
    record,
    sessions,
    learning,
    progress,
    subjects,
    practiceDeps,
    workspace,
    ratings,
    jobs,
    kids,
    mode,
    jobDeps,
    lessons,
    references,
    cancelled,
    profiles,
    library,
    images,
    material,
    sourceNotes,
  };
}

export const waitingJob = (id: string, over: Partial<Job> = {}): Job =>
  ({
    id,
    kind: 'material',
    file: '',
    subjectId: 'fr',
    subject: 'Französisch',
    title: 'Unité 2',
    status: 'waiting',
    created: '2026-12-07T08:00:00.000Z',
    result: {
      summary: '',
      kind: 'textbook',
      words: [{ question: 'die Mutter', answer: 'la mère' }],
      stumblingBlocks: [],
      goals: [],
      tasks: [
        {
          topic: 'Familie',
          level: 1,
          kind: 'word',
          question: ['die Mutter'],
          solutions: ['la mère'],
          explain: '',
          hint: '',
        },
      ],
    },
    ...over,
  }) as Job;

export function practiceMediator(options: Parameters<typeof topicDeps>[0] = {}) {
  const w = practiceWorld(options);
  const events = new RecordingEventLog();
  const mediator = createMediator(
    [
      register(StartPracticeCommand, new StartPracticeCommandHandler(w.practiceDeps)),
      register(SubmitAnswerCommand, new SubmitAnswerCommandHandler(w.practiceDeps)),
      register(NextTaskCommand, new NextTaskCommandHandler(w.practiceDeps)),
      register(ListenCommand, new ListenCommandHandler(w.practiceDeps)),
      register(FinishPracticeCommand, new FinishPracticeCommandHandler(w.practiceDeps)),
      register(DecideJobCommand, new DecideJobCommandHandler(w.jobDeps)),
      register(ApproveJobCommand, new ApproveJobCommandHandler(w.jobDeps)),
      register(StartJobRunCommand, new StartJobRunCommandHandler(w.jobDeps)),
      register(RecordJobResultCommand, new RecordJobResultCommandHandler(w.jobDeps)),
      register(RecordHomeworkReadingCommand, new RecordHomeworkReadingCommandHandler(w.jobDeps)),
      register(FailJobCommand, new FailJobCommandHandler(w.jobDeps)),
      register(CancelJobCommand, new CancelJobCommandHandler(w.jobDeps)),
      register(RecordJobProgressCommand, new RecordJobProgressCommandHandler(w.jobDeps)),
      register(FinishCheckJobCommand, new FinishCheckJobCommandHandler(w.jobDeps)),
      register(GetMaterialPromptQuery, new GetMaterialPromptQueryHandler(w.jobDeps)),
      register(GetExercisesPromptQuery, new GetExercisesPromptQueryHandler(w.jobDeps)),
      register(ListOpenJobsQuery, new ListOpenJobsQueryHandler(w.jobDeps)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [
        w.subjects,
        w.topics,
        w.goals,
        w.sessions,
        w.progress,
        w.learning,
        w.ratings,
        w.content.repository,
        w.material,
        w.library,
        w.lessons,
        w.references,
        w.jobs,
        w.practices,
      ],
      events,
      eventHandlers: w.eventHandlers,
    }),
  );
  const raised = () => events.written.flatMap((e) => e.events);
  return { ...w, mediator, events, raised };
}

const KID = 'kim';

const task = (id: string, topicId: string): PracticeTask & { topicId: string } => ({
  id,
  subject: 'fr',
  topic: 'Familie',
  level: 2,
  kind: 'word',
  question: [id],
  solutions: ['sol-' + id],
  explain: 'weil ' + id,
  hint: '',
  topicId,
});

export function practiceWithPlan(stepKind = 'practice') {
  const w = practiceMediator();
  w.topics.topics.push(topic('tp-a'), topic('tp-b'), topic('tp-m', 'ma'));
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'Unité 2',
        subject: 'fr',
        kind: 'topic',
        scope: { topicIds: ['tp-a'] },
        status: 'active',
        created: TODAY,
      },
      {
        id: 'g-2',
        title: 'Brüche',
        subject: 'ma',
        kind: 'topic',
        scope: { topicIds: ['tp-m'] },
        status: 'active',
        created: TODAY,
      },
    ],
    plan: [
      {
        id: 's-1',
        goalId: 'g-1',
        subject: 'fr',
        date: addDays(TODAY, 1),
        minutes: 15,
        kind: stepKind,
        title: 'Üben',
        focus: [],
        status: 'open',
      } as never,
    ],
  });
  w.record.content = {
    subjects: [
      { id: 'fr', name: 'Französisch' },
      { id: 'ma', name: 'Mathe' },
    ],
    tasks: [task('a1', 'tp-a'), task('a2', 'tp-a'), task('b1', 'tp-b'), task('b2', 'tp-b')],
    words: [],
    states: {},
  };
  const send = w.mediator.send.bind(w.mediator);
  const question = (v: { task?: { question: unknown[] } } | null | undefined) => String(v?.task?.question[0]);
  const answer = async (right: boolean) => {
    let r = await send(SubmitAnswerCommand, { kidId: KID, text: right ? 'sol-' + question(await view()) : 'nein' });
    while (r.answer?.view.task?.state === 'retry') r = await send(SubmitAnswerCommand, { kidId: KID, text: 'nein' });
    return r;
  };
  const view = async () =>
    (await w.practices.load(KID, 'alone')) &&
    (await import('../../src/main/application/practice/view.ts')).practiceView((await w.practices.load(KID, 'alone'))!);
  return { ...w, send, question, answer };
}

export function jobMediator(job: Partial<Job> = {}) {
  const w = practiceMediator();
  w.topics.topics.push(topic('tp-a'), topic('tp-b'), topic('tp-x', 'fr', { fromMaterial: true }));
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'Unité 2',
        subject: 'fr',
        kind: 'topic',
        scope: { topicIds: ['tp-a'] },
        status: 'active',
        created: TODAY,
      },
    ],
  });
  w.jobs.files.set('job-1', waitingJob('job-1', job));
  w.actor.parentsOpen = true;
  const decide = (input: Record<string, unknown> = {}) =>
    w.mediator.send(DecideJobCommand, { kidId: KID, jobId: 'job-1', approve: true, ...input });
  return { ...w, decide, job: () => w.jobs.files.get('job-1')! };
}
