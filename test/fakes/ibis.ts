import type { Actor } from '../../src/main/application/abstractions/ICurrentActor.ts';
import type { IbisEvent } from '../../src/main/application/abstractions/IIbisEvents.ts';
import type {
  IIbisHost,
  IIbisSessions,
  IJobEpisode,
  IPracticeEpisode,
  ITalkEpisode,
  PracticeBegin,
  PracticeEnd,
  PracticePart,
} from '../../src/main/application/abstractions/IIbisSessions.ts';
import type { JournalEntry } from '../../src/main/application/abstractions/IJournal.ts';
import type { IUnitOfWorkParticipant } from '../../src/main/application/abstractions/IUnitOfWork.ts';
import type { Mediator } from '../../src/main/application/abstractions/Mediator.ts';
import type { RequestType } from '../../src/main/application/abstractions/Mediator.ts';
import { AfterCommitQueue } from '../../src/main/application/behaviors/AfterCommitQueue.ts';
import { createMediator } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { StartIbisPracticeCommand } from '../../src/main/application/ibis/commands/StartIbisPractice.ts';
import type { IbisDeps } from '../../src/main/application/ibis/IbisDeps.ts';
import { RecordFollowsMissionChange } from '../../src/main/application/workspace/eventHandlers/RecordFollowsMissionChange.ts';
import type { Profile } from '../../src/main/domain/kids/types.ts';
import type { PracticeTask } from '../../src/main/domain/practice/types.ts';
import { agentWording } from '../../src/main/infrastructure/agents/shared/agentWording.ts';
import { ibisHandlers } from '../../src/main/presentation/handlers/ibisHandlers.ts';
import { workspaceHandlers } from '../../src/main/presentation/handlers/workspaceHandlers.ts';
import { addDays } from '../../src/shared/contracts/dates.ts';
import type { IbisPage, IbisPageTarget } from '../../src/shared/contracts/inputs.ts';
import type { PracticeStart } from '../../src/shared/contracts/inputs.ts';
import type { IbisForm, IbisView, TaskModel } from '../../src/shared/views/ibis.ts';
import type { SpokenText } from '../../src/shared/views/languages.ts';
import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog, TODAY } from './goals.ts';
import { InMemoryProfileRepository } from './kids.ts';
import { errorsInto } from './MemoryLogger.ts';
import { practiceWorld } from './practice.ts';
import { topic } from './topics.ts';
import { worksheetWorld } from './worksheets.ts';
import { workspaceDeps, workspaceParticipants } from './workspace.ts';

export const KID = 'kim';

export class FailingCommit implements IUnitOfWorkParticipant {
  failNext = false;

  begin(): void {}

  pendingEvents(): never[] {
    return [];
  }

  async commit(): Promise<void> {
    if (!this.failNext) return;
    this.failNext = false;
    throw new Error('disk full');
  }

  end(): void {}
}

export class FakePracticeEpisode implements IPracticeEpisode {
  readonly token: string;
  readonly kidId: string;
  readonly startedAt: string;
  readonly intro: string;
  readonly covers: string;
  readonly told: string[] = [];
  readonly said: string[] = [];
  readonly asked: string[] = [];
  readonly spoken: SpokenText[] = [];
  readonly models: TaskModel[] = [];
  view: PracticePart;
  end: PracticeEnd | null = null;
  isOpen = true;

  constructor(token: string, kidId: string, begin: PracticeBegin) {
    this.token = token;
    this.kidId = kidId;
    this.startedAt = begin.startedAt;
    this.intro = begin.intro(agentWording);
    this.covers = begin.covers;
    this.view = begin.view;
  }

  get isDone(): boolean {
    return this.end !== null;
  }

  tell(text: string): void {
    this.told.push(text);
  }

  show(view: PracticePart): void {
    this.view = view;
  }

  say(text: string): void {
    this.said.push(text);
  }

  showModel(model: TaskModel): boolean {
    if (!this.view.task || this.view.mode === 'test') return false;
    this.models.push(model);
    return true;
  }

  speak(text: SpokenText): void {
    this.spoken.push(text);
  }

  ask(text: string): void {
    this.asked.push(text);
  }

  finished(end: PracticeEnd): void {
    this.end = end;
    if (end.view) this.view = end.view;
  }
}

export class FakeTalkEpisode implements ITalkEpisode {
  readonly token: string;
  readonly kidId: string;
  readonly said: { text: string; options?: string[] }[] = [];
  readonly forms: { text: string; form: IbisForm }[] = [];
  readonly pages: { page: IbisPage; focus?: string; target?: IbisPageTarget }[] = [];
  current = true;
  practising = false;
  shownPage = 'today';
  notes = 0;
  shownEvents: IbisEvent[] = [];

  constructor(token: string, kidId: string) {
    this.token = token;
    this.kidId = kidId;
  }

  isCurrent(): boolean {
    return this.current;
  }

  page(): string {
    return this.shownPage;
  }

  say(text: string, options?: string[]): boolean {
    if (this.practising) return false;
    this.said.push({ text, ...(options ? { options } : {}) });
    return true;
  }

  showForm(text: string, form: IbisForm): boolean {
    if (this.practising) return false;
    this.forms.push({ text, form });
    return true;
  }

  openPage(page: IbisPage, focus?: string, target?: IbisPageTarget): boolean {
    if (this.practising) return false;
    this.pages.push({ page, ...(focus ? { focus } : {}), ...(target ? { target } : {}) });
    return true;
  }

  async noted(): Promise<void> {
    this.notes++;
  }

  eventsShown(events: IbisEvent[]): void {
    this.shownEvents = events;
  }
}

export class FakeIbisHost implements IIbisHost {
  readonly kidId: string;
  readonly talk: FakeTalkEpisode;
  readonly answered: { form: IbisForm; answered: unknown; text: string; shown: string }[] = [];
  readonly practices: FakePracticeEpisode[] = [];
  readonly opened: string[] = [];
  readonly heard: { text: string; page: string }[] = [];
  readonly #register: (episode: FakePracticeEpisode) => void;

  constructor(kidId: string, talk: FakeTalkEpisode, register: (episode: FakePracticeEpisode) => void) {
    this.kidId = kidId;
    this.talk = talk;
    this.#register = register;
  }

  open(page: string): void {
    this.opened.push(page);
  }

  view(): IbisView {
    return { status: 'waiting', owner: this.practice() ? 'practice' : 'talk', messages: [] };
  }

  kidSays(text: string, page: string): void {
    this.heard.push({ text, page });
  }

  setPage(page: string): void {
    this.talk.shownPage = page;
  }

  openForm(kind: IbisForm['kind']): IbisForm | undefined {
    return this.talk.forms.findLast((f) => f.form.kind === kind && !f.form.answered)?.form;
  }

  formAnswered(form: IbisForm, answered: NonNullable<IbisForm['answered']>, text: string, shown: string): void {
    form.answered = answered as never;
    this.answered.push({ form, answered, text, shown });
  }

  practice(): FakePracticeEpisode | null {
    const last = this.practices.at(-1);
    return last && !last.isDone ? last : null;
  }

  beginPractice(begin: PracticeBegin): void {
    const episode = new FakePracticeEpisode(`p${this.practices.length + 1}`, this.kidId, begin);
    this.practices.push(episode);
    this.talk.practising = true;
    this.#register(episode);
  }
}

export class FakeJobEpisode implements IJobEpisode {
  readonly #draws = new Map<string, number>();
  readonly token: string;
  readonly kidId: string;
  readonly jobId: string;

  constructor(token: string, kidId: string, jobId: string) {
    this.token = token;
    this.kidId = kidId;
    this.jobId = jobId;
  }

  drawn(template: string): number {
    const count = (this.#draws.get(template) ?? 0) + 1;
    this.#draws.set(template, count);
    return count;
  }
}

export class FakeIbisSessions implements IIbisSessions {
  readonly #talks = new Map<string, FakeTalkEpisode>();
  readonly #practices = new Map<string, FakePracticeEpisode>();
  readonly #hosts = new Map<string, FakeIbisHost>();
  readonly #jobs = new Map<string, FakeJobEpisode>();

  agentReady(): void {}

  openJob(kidId: string, jobId: string): FakeJobEpisode {
    const episode = new FakeJobEpisode(`j${kidId}${jobId}`.replace(/\W/g, '_'), kidId, jobId);
    this.#jobs.set(episode.token, episode);
    return episode;
  }

  job(token: string, kidId: string): FakeJobEpisode {
    const episode = this.#jobs.get(token);
    if (!episode || episode.kidId !== kidId) throw new Error('This conversation has ended.');
    return episode;
  }

  async host(kidId: string): Promise<FakeIbisHost> {
    return this.hostOf(kidId);
  }

  hostOf(kidId: string): FakeIbisHost {
    let host = this.#hosts.get(kidId);
    if (!host) {
      const talk = new FakeTalkEpisode(`t${kidId}`, kidId);
      this.#talks.set(talk.token, talk);
      host = new FakeIbisHost(kidId, talk, (p) => this.#practices.set(p.token, p));
      this.#hosts.set(kidId, host);
    }
    return host;
  }

  talk(token: string, kidId: string): FakeTalkEpisode {
    const talk = this.#talks.get(token);
    if (!talk || talk.kidId !== kidId) throw new Error('This conversation has ended.');
    return talk;
  }

  practice(token: string, kidId: string): FakePracticeEpisode {
    const practice = this.#practices.get(token);
    if (!practice || practice.kidId !== kidId) throw new Error('This conversation has ended.');
    return practice;
  }

  isLive(token: string | undefined, kidId: string): boolean {
    return (
      token !== undefined &&
      (this.#talks.get(token) ?? this.#practices.get(token) ?? this.#jobs.get(token))?.kidId === kidId
    );
  }

  end(token: string): void {
    this.#talks.delete(token);
    this.#practices.delete(token);
    this.#jobs.delete(token);
  }

  stop(): void {}

  stopAll(): void {}
}

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: KID,
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '5',
  about: '',
  maxMinutes: 40,
  freeDays: [],
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  created: '2026-01-01',
  ...over,
});

export const ibisTask = (id: string, topicId: string, subject = 'fr'): PracticeTask & { topicId: string } => ({
  id,
  subject,
  topic: 'Familie',
  level: 2,
  kind: 'word',
  question: ['Frage ' + id],
  solutions: ['sol-' + id],
  explain: 'weil ' + id,
  hint: 'Tipp ' + id,
  topicId,
});

function seed(w: ReturnType<typeof practiceWorld>): void {
  w.topics.topics.push(topic('tp-a'), topic('tp-b'), topic('tp-m', 'ma'));
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'Unité 2',
        subject: 'fr',
        kind: 'exam',
        targetDate: addDays(TODAY, 5),
        scope: { topicIds: ['tp-a'] },
        status: 'active',
        created: TODAY,
      },
    ],
    plan: [
      {
        id: 's-1',
        goalId: 'g-1',
        subject: 'fr',
        date: TODAY,
        minutes: 15,
        kind: 'practice',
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
    ] as never,
    tasks: [ibisTask('a1', 'tp-a'), ibisTask('a2', 'tp-a'), ibisTask('b1', 'tp-b'), ibisTask('m1', 'tp-m', 'ma')],
    words: [
      { id: 'w-a', subject: 'fr', question: 'die Mutter', answer: 'la mère', topicId: 'tp-a' },
      { id: 'w-b', subject: 'fr', question: 'eins', answer: 'un', topicId: 'tp-b' },
    ] as never,
    states: {},
  };
}

type ToolInput<A> = { kidId: string; token: string; args: A };

export function ibisWorld() {
  const w = practiceWorld();
  seed(w);
  const errors: string[] = [];
  const afterCommit = new AfterCommitQueue(errorsInto(errors));
  const ws = worksheetWorld(w, afterCommit);
  const ibis = new FakeIbisSessions();
  const journal: JournalEntry[] = [];
  const ibisEvents: IbisEvent[] = [];
  const profiles = new InMemoryProfileRepository(new Map([[KID, profile()]]));
  let seconds = 0;
  const commits = new FailingCommit();
  const workspace = w.workspace;
  const deps: IbisDeps = {
    ...w.practiceDeps,
    afterCommit,
    // Why it ticks: a practice is told apart from the one before by its start time.
    clock: { today: () => TODAY, now: () => `${TODAY}T10:00:${String(seconds++ % 60).padStart(2, '0')}.000Z` },
    ibis,
    profiles,
    planSettings: w.deps.planSettings,
    days: w.deps.days,
    journal: {
      read: async (_kidId, last) => journal.slice(-last),
      append: async (_kidId, entry) => {
        journal.push({ at: `${TODAY}T10:00:00.000Z`, ...entry });
      },
    },
    ibisEvents: {
      peek: async () => [...ibisEvents],
      drop: async (_kidId, handedOver) => {
        for (const e of handedOver) {
          const at = ibisEvents.findIndex((x) => x.at === e.at && x.text === e.text);
          if (at >= 0) ibisEvents.splice(at, 1);
        }
      },
    },
    sheets: ws.worksheetDeps,
    logger: errorsInto(errors),
    workspace: workspaceDeps(w, workspace, profiles, { today: () => TODAY, now: () => `${TODAY}T10:00:00.000Z` }),
    lessons: w.lessons,
  };
  const events = new RecordingEventLog();
  const locks = new FakeLocks();
  const mediator: Mediator = createMediator(
    [...ibisHandlers(deps), ...workspaceHandlers(deps.workspace, deps)],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks,
      participants: [
        w.subjects,
        w.topics,
        w.goals,
        w.days,
        w.sessions,
        w.progress,
        w.learning,
        w.ratings,
        w.content.repository,
        ...workspaceParticipants(workspace),
        w.lessons,
        w.references,
        w.jobs,
        ws.files,
        ws.worksheets,
        commits,
        w.practices,
        afterCommit,
      ],
      events,
      afterCommitSteps: afterCommit,
      eventHandlers: [...w.eventHandlers, new RecordFollowsMissionChange(deps.workspace.records)],
    }),
  );
  const host = ibis.hostOf(KID);
  const as = (actor: Actor) => {
    w.actor.actor = actor;
    return mediator;
  };
  const start = async (input: PracticeStart = { subjectId: 'fr' }) => {
    await as('kid').send(StartIbisPracticeCommand, { kidId: KID, start: input });
    return host.practice()!;
  };
  const tool = <I, R, A>(
    type: RequestType<I, R, ToolInput<A>>,
    args: A,
    episode: { kidId: string; token: string } = host.practice() ?? host.talk,
  ): Promise<R> => as('ibis').send(type, { kidId: episode.kidId, token: episode.token, args });
  const flat = <I, R, Raw extends { kidId: string; token: string }>(
    type: RequestType<I, R, Raw>,
    args: Omit<Raw, 'kidId' | 'token'>,
  ): Promise<R> => as('ibis').send(type, { kidId: KID, token: host.talk.token, ...args } as Raw);
  return {
    ...w,
    ...ws,
    deps,
    ibis,
    host,
    talk: host.talk,
    journal,
    ibisEvents,
    errors,
    events,
    locks,
    commits,
    workspace,
    as,
    start,
    tool,
    flat,
  };
}
