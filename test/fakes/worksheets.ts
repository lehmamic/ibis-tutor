import type { IAfterCommit } from '../../src/main/application/abstractions/IAfterCommit.ts';
import type { IUnitOfWorkParticipant } from '../../src/main/application/abstractions/IUnitOfWork.ts';
import {
  type IWorksheetFiles,
  SHEET_PARTS,
  type SheetPart,
} from '../../src/main/application/abstractions/IWorksheetFiles.ts';
import type { IWorksheetRepository } from '../../src/main/application/abstractions/IWorksheetRepository.ts';
import { AfterCommitQueue } from '../../src/main/application/behaviors/AfterCommitQueue.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { StartQueuedJob } from '../../src/main/application/jobs/eventHandlers/StartQueuedJob.ts';
import {
  AddWorksheetPhotosCommand,
  AddWorksheetPhotosCommandHandler,
} from '../../src/main/application/worksheets/commands/AddWorksheetPhotos.ts';
import {
  ChangeSheetFeedbackCommand,
  ChangeSheetFeedbackCommandHandler,
} from '../../src/main/application/worksheets/commands/ChangeSheetFeedback.ts';
import {
  ClarifyWorksheetItemCommand,
  ClarifyWorksheetItemCommandHandler,
} from '../../src/main/application/worksheets/commands/ClarifyWorksheetItem.ts';
import {
  ComposeWorksheetCommand,
  ComposeWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/ComposeWorksheet.ts';
import {
  CorrectWorksheetReadingCommand,
  CorrectWorksheetReadingCommandHandler,
} from '../../src/main/application/worksheets/commands/CorrectWorksheetReading.ts';
import {
  CreateWorksheetCommand,
  CreateWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/CreateWorksheet.ts';
import {
  FailWorksheetCheckCommand,
  FailWorksheetCheckCommandHandler,
} from '../../src/main/application/worksheets/commands/FailWorksheetCheck.ts';
import {
  GiveSheetFeedbackCommand,
  GiveSheetFeedbackCommandHandler,
} from '../../src/main/application/worksheets/commands/GiveSheetFeedback.ts';
import {
  OpenWorksheetCommand,
  OpenWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/OpenWorksheet.ts';
import {
  RecordSheetDiagnosisCommand,
  RecordSheetDiagnosisCommandHandler,
} from '../../src/main/application/worksheets/commands/RecordSheetDiagnosis.ts';
import {
  RecordWorksheetCheckCommand,
  RecordWorksheetCheckCommandHandler,
} from '../../src/main/application/worksheets/commands/RecordWorksheetCheck.ts';
import {
  RemoveSheetFeedbackCommand,
  RemoveSheetFeedbackCommandHandler,
} from '../../src/main/application/worksheets/commands/RemoveSheetFeedback.ts';
import {
  RemoveWorksheetCommand,
  RemoveWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/RemoveWorksheet.ts';
import {
  ReturnWorksheetCommand,
  ReturnWorksheetCommandHandler,
} from '../../src/main/application/worksheets/commands/ReturnWorksheet.ts';
import {
  GetSheetDiagnosisPromptQuery,
  GetSheetDiagnosisPromptQueryHandler,
} from '../../src/main/application/worksheets/queries/GetSheetDiagnosisPrompt.ts';
import {
  GetWorksheetCheckPromptQuery,
  GetWorksheetCheckPromptQueryHandler,
} from '../../src/main/application/worksheets/queries/GetWorksheetCheckPrompt.ts';
import {
  GetWorksheetResultQuery,
  GetWorksheetResultQueryHandler,
} from '../../src/main/application/worksheets/queries/GetWorksheetResult.ts';
import {
  ListSheetFeedbackQuery,
  ListSheetFeedbackQueryHandler,
} from '../../src/main/application/worksheets/queries/ListSheetFeedback.ts';
import type { WorksheetDeps } from '../../src/main/application/worksheets/WorksheetDeps.ts';
import type { Task } from '../../src/main/domain/content/types.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import type { WorksheetRecord } from '../../src/main/domain/worksheets/types.ts';
import { Worksheet } from '../../src/main/domain/worksheets/Worksheet.ts';
import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog, TODAY } from './goals.ts';
import { testMethods } from './methods.ts';
import { practiceWorld } from './practice.ts';
import { topic } from './topics.ts';

const runAtOnce: IAfterCommit = { run: async (_kidId, step) => void (await step()) };

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export class InMemoryWorksheetRepository implements IWorksheetRepository {
  readonly files = new Map<string, WorksheetRecord>();
  readonly #open = new Map<string, Map<string, Worksheet>>();
  readonly #removed = new Map<string, Set<string>>();

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
    this.#removed.set(kidId, new Set());
  }

  remove(kidId: string, sheetId: string): void {
    this.#removed.get(kidId)!.add(sheetId);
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

  async read(_kidId: string, sheetId: string): Promise<WorksheetRecord | null> {
    const file = this.files.get(sheetId);
    return file ? copy(file) : null;
  }

  async list(): Promise<WorksheetRecord[]> {
    return [...this.files.values()].map(copy);
  }

  async listOpen(kidId: string): Promise<WorksheetRecord[]> {
    const opened = this.#open.get(kidId);
    if (!opened) throw new Error('only inside a command');
    const open = new Map([...opened.values()].map((s) => [s.state.id, copy(s.toFile())]));
    return [...[...this.files.values()].filter((f) => !open.has(f.id)).map(copy), ...open.values()];
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#open.get(kidId)?.values() ?? [])].flatMap((s) => s.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    const removed = this.#removed.get(kidId) ?? new Set();
    for (const sheet of this.#open.get(kidId)?.values() ?? [])
      if (!removed.has(sheet.state.id)) this.files.set(sheet.state.id, copy(sheet.toFile()));
    for (const id of removed) this.files.delete(id);
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
    this.#removed.delete(kidId);
  }
}

export class InMemoryWorksheetFiles implements IWorksheetFiles, IUnitOfWorkParticipant {
  readonly pdfs: string[] = [];
  readonly scans: string[] = [];
  readonly #open = new Map<string, { pdfs: string[]; scans: string[]; removed: string[] }>();

  begin(kidId: string): void {
    this.#open.set(kidId, { pdfs: [], scans: [], removed: [] });
  }

  #pending(kidId: string) {
    const open = this.#open.get(kidId);
    if (!open) throw new Error('only inside a command');
    return open;
  }

  async addPdf(
    kidId: string,
    sheet: WorksheetRecord,
    _view: unknown,
    parts: readonly SheetPart[] = SHEET_PARTS,
  ): Promise<void> {
    for (const part of parts) this.#pending(kidId).pdfs.push(this.pdfPath(kidId, sheet.id, part).slice(0, -4));
  }

  pdfPath(_kidId: string, sheetId: string, part: SheetPart = 'sheet'): string {
    return sheetId + (part === 'solutions' ? '-solutions' : '') + '.pdf';
  }

  async hasPdf(kidId: string, sheetId: string, part: SheetPart): Promise<boolean> {
    return this.pdfs.includes(this.pdfPath(kidId, sheetId, part).slice(0, -4));
  }

  scanPath(_kidId: string, scan: string): string {
    return 'worksheets/' + scan;
  }

  async scanPicture(_kidId: string, scan: string): Promise<string | null> {
    return this.scans.includes(scan) && /\.(jpe?g|png)$/.test(scan) ? 'data:image/png;base64,AAAA' : null;
  }

  removeScans(kidId: string, scans: readonly string[]): void {
    this.#pending(kidId).removed.push(...scans);
  }

  removeAll(kidId: string, sheet: WorksheetRecord): void {
    const pdfs = SHEET_PARTS.map((part) => this.pdfPath(kidId, sheet.id, part).slice(0, -4));
    this.#pending(kidId).removed.push(...pdfs, ...(sheet.scans ?? []));
  }

  addScan(kidId: string, sheetId: string, page: number, upload: { name: string }): string {
    const name =
      sheetId + '-scan' + (page > 1 ? '-' + page : '') + '.' + (upload.name.split('.').pop() ?? '').toLowerCase();
    this.#pending(kidId).scans.push(name);
    return name;
  }

  pendingEvents(): DomainEvent[] {
    return [];
  }

  async commit(kidId: string): Promise<void> {
    const open = this.#pending(kidId);
    this.pdfs.push(...open.pdfs.splice(0));
    this.scans.push(...open.scans.splice(0));
    for (const gone of open.removed.splice(0))
      for (const list of [this.pdfs, this.scans]) if (list.includes(gone)) list.splice(list.indexOf(gone), 1);
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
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

export function worksheetWorld(w: ReturnType<typeof practiceWorld>, afterCommit: IAfterCommit = runAtOnce) {
  const worksheets = new InMemoryWorksheetRepository();
  const files = new InMemoryWorksheetFiles();
  w.content.repository.tasks = [1, 2, 3, 4, 5].map((i) => sheetTask(i));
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
    afterCommit,
    window: {
      news: (a) => {
        news.push(a);
      },
    },
    subjects: w.subjects,
    topics: w.topics,
    goals: w.goals,
    progress: w.progress,
    learning: w.learning,
    methods: testMethods,
    ratings: w.ratings,
    records: w.workspace.records,
    notes: w.workspace.notes,
    material: w.material,
    missions: w.workspace.missions,
    materials: w.content.materials,
    sessions: w.sessions,
    content: w.content.repository,
    jobs: w.jobs,
    planSettings: w.deps.planSettings,
    clock: w.deps.clock,
    ids: w.deps.ids,
    actor: w.actor,
  };
  return { worksheets, files, opened, news, worksheetDeps: deps };
}

const KID = 'kim';

export function worksheetMediator() {
  const w = practiceWorld();
  const afterCommit = new AfterCommitQueue({ debug: () => {}, info: () => {}, warn: () => {}, error: () => {} });
  const ws = worksheetWorld(w, afterCommit);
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
      register(RecordSheetDiagnosisCommand, new RecordSheetDiagnosisCommandHandler(ws.worksheetDeps)),
      register(GetSheetDiagnosisPromptQuery, new GetSheetDiagnosisPromptQueryHandler(ws.worksheetDeps)),
      register(ClarifyWorksheetItemCommand, new ClarifyWorksheetItemCommandHandler(ws.worksheetDeps)),
      register(GetWorksheetCheckPromptQuery, new GetWorksheetCheckPromptQueryHandler(ws.worksheetDeps)),
      register(AddWorksheetPhotosCommand, new AddWorksheetPhotosCommandHandler(ws.worksheetDeps)),
      register(RemoveWorksheetCommand, new RemoveWorksheetCommandHandler(ws.worksheetDeps)),
      register(CorrectWorksheetReadingCommand, new CorrectWorksheetReadingCommandHandler(ws.worksheetDeps)),
      register(GetWorksheetResultQuery, new GetWorksheetResultQueryHandler(ws.worksheetDeps)),
      register(OpenWorksheetCommand, new OpenWorksheetCommandHandler(ws.worksheetDeps)),
      register(ChangeSheetFeedbackCommand, new ChangeSheetFeedbackCommandHandler(ws.worksheetDeps)),
      register(GiveSheetFeedbackCommand, new GiveSheetFeedbackCommandHandler(ws.worksheetDeps)),
      register(RemoveSheetFeedbackCommand, new RemoveSheetFeedbackCommandHandler(ws.worksheetDeps)),
      register(ListSheetFeedbackQuery, new ListSheetFeedbackQueryHandler(ws.worksheetDeps)),
      register(FailWorksheetCheckCommand, new FailWorksheetCheckCommandHandler(ws.worksheetDeps)),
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
        w.workspace.notes,
        w.material,
        w.content.repository,
        w.jobs,
        ws.files,
        ws.worksheets,
        w.practices,
        afterCommit,
      ],
      afterCommitSteps: afterCommit,
      events,
      eventHandlers: [...w.eventHandlers, new StartQueuedJob(jobs, { ...ws.worksheetDeps.window, jobEnded() {} })],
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

type SheetForPhoto = { code: string; tasks: readonly { solutions: readonly string[] }[] };

export const photoAnswer = (sheet: SheetForPhoto, outcomes: readonly (boolean | null)[], reads: string[] = []) => ({
  code: sheet.code,
  items: outcomes.map((right, i) => ({
    n: i + 1,
    read: reads[i] ?? (right === null ? '?' : right ? sheet.tasks[i].solutions[0] : 'falsch'),
    ...(right === null ? { unsure: true } : {}),
  })),
});

export const MATH_SHEET = 'ws-m';

export const wrongMathSheet = (over: Partial<WorksheetRecord> = {}): WorksheetRecord => ({
  id: MATH_SHEET,
  code: 'M2B',
  subject: 'ma',
  title: 'Subtraktion',
  test: false,
  tasks: ['42 − 17', '53 − 28', '61 − 34', '70 − 25'].map((question, i) =>
    sheetTask(i + 1, {
      subject: 'ma',
      topic: 'Subtraktion',
      topicId: 'tp-m',
      kind: 'number',
      question: [question],
      solutions: [['25', '25', '27', '45'][i]],
    }),
  ),
  created: TODAY,
  status: 'returned',
  scans: ['ws-m-scan.jpg'],
  ...over,
});

export const MATH_READ = {
  items: [
    { n: 1, read: '35', work: '12 − 7 = 5, 40 − 10 = 30' },
    { n: 2, read: '25' },
    { n: 3, read: '', unsure: false },
    { n: 4, read: '55' },
  ],
};

type SheetMediator = ReturnType<typeof worksheetMediator>;

// Why the first half only: the other tasks are on a "forgotten page" and stay missing.
export async function checkedWithMissing({ w, mediator }: Pick<SheetMediator, 'w' | 'mediator'>) {
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, goalId: 'g-1' });
  await mediator.send(ReturnWorksheetCommand, {
    kidId: KID,
    sheetId: sheet.id,
    files: [{ name: 'seite1.jpg', bytes: new ArrayBuffer(4) }],
  });
  const half = Math.ceil(sheet.tasks.length / 2);
  const answer = photoAnswer(
    sheet,
    sheet.tasks.slice(0, half).map((_, i) => i !== 0),
  );
  const actor = w.actor.actor;
  w.actor.actor = 'app';
  const count = await mediator.send(RecordWorksheetCheckCommand, { kidId: KID, sheetId: sheet.id, answer });
  w.actor.actor = actor;
  const missing = sheet.tasks.map((_, i) => i + 1).filter((n) => n > half);
  return { sheet, count: count!, missing };
}
