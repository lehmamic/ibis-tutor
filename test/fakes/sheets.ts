// sheets.ts – The worksheet use cases as the file tests use them: commands sent through a mediator wired with the
// real repositories (IBIS_HOME), and a printer the test gives. Import it after IBIS_HOME is set.
import type { Actor } from '../../src/main/application/abstractions/ICurrentActor.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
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
  FailWorksheetCheckCommand,
  FailWorksheetCheckCommandHandler,
} from '../../src/main/application/worksheets/commands/FailWorksheetCheck.ts';
import {
  RecordWorksheetCheckCommand,
  RecordWorksheetCheckCommandHandler,
} from '../../src/main/application/worksheets/commands/RecordWorksheetCheck.ts';
import type { NewWorksheet, SheetByRule } from '../../src/main/application/worksheets/makeWorksheet.ts';
import type { WorksheetDeps } from '../../src/main/application/worksheets/WorksheetDeps.ts';
import type { WorksheetItemResult, WorksheetRecord } from '../../src/main/domain/worksheets/types.ts';
import { Worksheet } from '../../src/main/domain/worksheets/Worksheet.ts';
import { eventLog } from '../../src/main/infrastructure/events/JsonlEventLog.ts';
import { FileJobContent } from '../../src/main/infrastructure/jobs/FileJobContent.ts';
import { JsonJobRepository } from '../../src/main/infrastructure/jobs/JsonJobRepository.ts';
import { JsonGoalRepository } from '../../src/main/infrastructure/persistence/JsonGoalRepository.ts';
import { JsonSubjectRepository } from '../../src/main/infrastructure/persistence/JsonSubjectRepository.ts';
import { JsonTopicRepository } from '../../src/main/infrastructure/persistence/JsonTopicRepository.ts';
import { StorageLockManager } from '../../src/main/infrastructure/persistence/StorageLockManager.ts';
import { JsonProgressRepository } from '../../src/main/infrastructure/practice/JsonProgressRepository.ts';
import { idGenerator, systemClock } from '../../src/main/infrastructure/system/SystemClock.ts';
import { fileWorksheets } from '../../src/main/infrastructure/worksheets/FileWorksheets.ts';
import {
  JsonWorksheetRepository,
  writeWorksheet,
} from '../../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts';
import { FakeActor } from './goals.ts';

export { stepForSheet } from '../../src/main/application/worksheets/stepForSheet.ts';

export type Print = (html: string) => Promise<Buffer>;

const opened: string[] = [];
export const openedFiles = (): readonly string[] => opened;

function mediator(actor: Actor, print: Print = async () => Buffer.from('')) {
  const who = new FakeActor();
  who.actor = actor;
  const worksheets = new JsonWorksheetRepository();
  const subjects = new JsonSubjectRepository(),
    topics = new JsonTopicRepository(),
    goals = new JsonGoalRepository(),
    progress = new JsonProgressRepository();
  const jobs = new JsonJobRepository(new FileJobContent());
  const deps: WorksheetDeps = {
    worksheets,
    files: fileWorksheets({ print }),
    opener: {
      open: (f) => {
        opened.push(f);
      },
    },
    window: { news() {} },
    subjects,
    topics,
    goals,
    progress,
    jobs,
    clock: systemClock,
    ids: idGenerator,
    actor: who,
  };
  return createMediator(
    [
      register(ComposeWorksheetCommand, new ComposeWorksheetCommandHandler(deps)),
      register(CreateWorksheetCommand, new CreateWorksheetCommandHandler(deps)),
      register(RecordWorksheetCheckCommand, new RecordWorksheetCheckCommandHandler(deps)),
      register(FailWorksheetCheckCommand, new FailWorksheetCheckCommandHandler(deps)),
      register(ClarifyWorksheetItemCommand, new ClarifyWorksheetItemCommandHandler(deps)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: who,
      folder: { missing: false, moving: false },
      locks: new StorageLockManager(),
      participants: [subjects, topics, goals, progress, jobs, worksheets],
      events: eventLog,
    }),
  );
}

// A sheet Ibis puts together (create_worksheet); the errors are for Ibis.
export async function createWorksheet(kidId: string, input: NewWorksheet, print?: Print): Promise<WorksheetRecord> {
  const made = await mediator('ibis', print).send(ComposeWorksheetCommand, { kidId, sheet: input });
  return (await import('../../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')).readWorksheet(
    kidId,
    made.id,
  ) as Promise<WorksheetRecord>;
}

// A sheet by the fixed rule, as the kid makes it.
export function fallbackWorksheet(kidId: string, input: SheetByRule, print?: Print): Promise<WorksheetRecord> {
  return mediator('kid', print).send(CreateWorksheetCommand, { kidId, ...input });
}

export const mergeCheck = (sheet: WorksheetRecord, answer: unknown): WorksheetItemResult[] =>
  Worksheet.restore('test', JSON.parse(JSON.stringify(sheet))).read(answer);

// The result of a returned sheet. The sheet as given is saved first (a test may set its step).
export async function applyCheck(kidId: string, sheet: WorksheetRecord, items: WorksheetItemResult[]) {
  await writeWorksheet(kidId, sheet);
  return mediator('app').send(RecordWorksheetCheckCommand, { kidId, sheetId: sheet.id, items });
}

export function checkFailed(kidId: string, sheetId: string, error: string) {
  return mediator('app').send(FailWorksheetCheckCommand, { kidId, sheetId, error });
}

export function clarifyItem(kidId: string, sheetId: string, n: number, correct: boolean): Promise<string> {
  return mediator('ibis').send(ClarifyWorksheetItemCommand, { kidId, worksheetId: sheetId, n, correct });
}
