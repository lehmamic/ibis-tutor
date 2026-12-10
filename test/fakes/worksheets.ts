// worksheets.ts – In-memory stand-ins for the worksheets and their files, and the worksheet deps of a practice world.
// worksheetMediator wires the worksheet use cases through the real behaviors for their tests.
import type { IWorksheetFiles } from '../../src/main/application/abstractions/IWorksheetFiles.ts';
import type { IWorksheetRepository } from '../../src/main/application/abstractions/IWorksheetRepository.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { StartQueuedJob } from '../../src/main/application/jobs/eventHandlers/StartQueuedJob.ts';
import {
  ClarifyWorksheetItemCommand,
  ClarifyWorksheetItemCommandHandler,
} from '../../src/main/application/worksheets/commands/ClarifyWorksheetItem.ts';
import {
  ComposeWorksheetCommand,
  ComposeWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/ComposeWorksheet.ts';
import {
  CreateWorksheetCommand,
  CreateWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/CreateWorksheet.ts';
import {
  RecordWorksheetCheckCommand,
  RecordWorksheetCheckCommandHandler,
} from '../../src/main/application/worksheets/commands/RecordWorksheetCheck.ts';
import {
  ReturnWorksheetCommand,
  ReturnWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/ReturnWorksheet.ts';
import type { WorksheetDeps } from '../../src/main/application/worksheets/WorksheetDeps.ts';
import type { Task } from '../../src/main/domain/content/types.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import type { Session, SessionTask } from '../../src/main/domain/kids/types.ts';
import type { WorksheetRecord } from '../../src/main/domain/worksheets/types.ts';
import { Worksheet } from '../../src/main/domain/worksheets/Worksheet.ts';
import { FakeLocks, RecordingEventLog, TODAY } from './goals.ts';
import { practiceWorld } from './practice.ts';
import { topic } from './topics.ts';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export class InMemoryWorksheetRepository implements IWorksheetRepository {
  readonly files = new Map<string, WorksheetRecord>();
  readonly #open = new Map<string, Map<string, Worksheet>>();

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
  }

  async load(kidId: string, sheetId: string): Promise<Worksheet | null> {
    const open = this.#open.get(kidId);
    if (!open) throw new Error('only inside a command');
    const file = this.files.get(sheetId);
    if (!open.has(sheetId) && file) open.set(sheetId, Worksheet.restore(kidId, copy(file)));
    return open.get(sheetId) ?? null;
  }

  add(sheet: Worksheet): void {
    this.#open.get(sheet.id)!.set(sheet.state.id, sheet);
  }

  async list(): Promise<WorksheetRecord[]> {
    return [...this.files.values()].map(copy);
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#open.get(kidId)?.values() ?? [])].flatMap((s) => s.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const sheet of this.#open.get(kidId)?.values() ?? []) this.files.set(sheet.state.id, copy(sheet.toFile()));
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
  }
}

export class InMemoryWorksheetFiles implements IWorksheetFiles {
  tasks_: Task[] = [];
  readonly pdfs: string[] = [];
  readonly scans: string[] = [];
  readonly sessions = new Map<string, Session>();

  async tasks(): Promise<Task[]> {
    return copy(this.tasks_);
  }

  async savePdf(_kidId: string, sheet: WorksheetRecord): Promise<void> {
    this.pdfs.push(sheet.id);
  }

  pdfPath(_kidId: string, sheetId: string): string {
    return sheetId + '.pdf';
  }

  scanName(sheetId: string): string {
    return sheetId + '-scan.jpg';
  }

  async saveScan(_kidId: string, name: string): Promise<void> {
    this.scans.push(name);
  }

  async saveSession(_kidId: string, session: Session): Promise<string> {
    const name = `session-${this.sessions.size + 1}.json`;
    this.sessions.set(name, copy(session));
    return name;
  }

  async addToSession(_kidId: string, file: string, task: SessionTask, stars: number): Promise<boolean> {
    const s = this.sessions.get(file);
    if (!s) return false;
    s.tasks.push(task);
    s.total++;
    if (task.correct) {
      s.correct++;
      s.stars += stars;
    }
    return true;
  }
}

export const sheetTask = (i: number, over: Partial<Task> = {}): Task => ({
  id: 't-' + i,
  subject: 'fr',
  topic: 'Familie',
  level: 1,
  kind: 'word',
  question: ['Wort ' + i],
  solutions: ['mot' + i],
  explain: '',
  hint: '',
  topicId: 'tp-a',
  ...over,
});

export function worksheetWorld(w: ReturnType<typeof practiceWorld>) {
  const worksheets = new InMemoryWorksheetRepository();
  const files = new InMemoryWorksheetFiles();
  files.tasks_ = [1, 2, 3, 4, 5].map((i) => sheetTask(i));
  const opened: string[] = [];
  const news: string[] = [];
  const deps: WorksheetDeps = {
    worksheets,
    files,
    opener: {
      open: (f) => {
        opened.push(f);
      },
    },
    window: {
      news: (a) => {
        news.push(a);
      },
    },
    subjects: w.subjects,
    topics: w.topics,
    goals: w.goals,
    progress: w.progress,
    jobs: w.jobs,
    clock: w.deps.clock,
    ids: w.deps.ids,
    actor: w.actor,
  };
  return { worksheets, files, opened, news, worksheetDeps: deps };
}

const KID = 'kim';

export function worksheetMediator() {
  const w = practiceWorld();
  const ws = worksheetWorld(w);
  const events = new RecordingEventLog();
  const started: string[] = [];
  const order: string[] = [];
  const jobs = {
    start: (_kidId: string, jobId: string) => {
      order.push('start');
      started.push(jobId);
    },
  };
  const commit = w.jobs.commit.bind(w.jobs);
  w.jobs.commit = async (kidId: string) => {
    order.push('commit');
    await commit(kidId);
  };
  const mediator = createMediator(
    [
      register(CreateWorksheetCommand, new CreateWorksheetCommandHandler(ws.worksheetDeps)),
      register(ComposeWorksheetCommand, new ComposeWorksheetCommandHandler(ws.worksheetDeps)),
      register(ReturnWorksheetCommand, new ReturnWorksheetCommandHandler(ws.worksheetDeps)),
      register(RecordWorksheetCheckCommand, new RecordWorksheetCheckCommandHandler(ws.worksheetDeps)),
      register(ClarifyWorksheetItemCommand, new ClarifyWorksheetItemCommandHandler(ws.worksheetDeps)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [w.subjects, w.topics, w.goals, w.progress, w.jobs, ws.worksheets, w.practices],
      events,
      eventHandlers: [...w.eventHandlers, new StartQueuedJob(jobs, ws.worksheetDeps.window)],
    }),
  );
  w.topics.topics.push(topic('tp-a'));
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'Unité 2',
        subject: 'fr',
        kind: 'topic',
        topics: [],
        topicIds: ['tp-a'],
        status: 'active',
        created: TODAY,
      },
    ],
    plan: [
      {
        id: 's-1',
        goalId: 'g-1',
        subject: 'fr',
        date: '2026-12-09',
        minutes: 15,
        kind: 'worksheet',
        title: 'Blatt',
        focus: [],
        status: 'open',
      },
    ],
    appointments: [],
  });
  const raised = () => events.written.flatMap((e) => e.events.map((x) => x.type));
  return { w, ws, mediator, events, raised, started, order };
}
