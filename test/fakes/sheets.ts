import type { z } from 'zod';

import type { Actor } from '../../src/main/application/abstractions/ICurrentActor.ts';
import { AfterCommitQueue } from '../../src/main/application/behaviors/AfterCommitQueue.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { ibisEventText } from '../../src/main/application/conversation/eventText.ts';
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
import type { composedSheetArgs } from '../../src/main/application/worksheets/composeWorksheet.ts';
import type { SheetByRule } from '../../src/main/application/worksheets/makeWorksheet.ts';
import type { WorksheetDeps } from '../../src/main/application/worksheets/WorksheetDeps.ts';
import { withSuggestions } from '../../src/main/domain/practice/amounts.ts';
import type { WorksheetItemResult, WorksheetRecord } from '../../src/main/domain/worksheets/types.ts';
import { Worksheet } from '../../src/main/domain/worksheets/Worksheet.ts';
import { JsonContentRepository } from '../../src/main/infrastructure/content/JsonContentRepository.ts';
import { JsonlEventLog } from '../../src/main/infrastructure/events/JsonlEventLog.ts';
import { JsonJobRepository } from '../../src/main/infrastructure/jobs/JsonJobRepository.ts';
import { JsonMaterialRepository } from '../../src/main/infrastructure/material/JsonMaterialRepository.ts';
import { JsonGoalRepository } from '../../src/main/infrastructure/persistence/JsonGoalRepository.ts';
import { JsonLearningRecordRepository } from '../../src/main/infrastructure/persistence/JsonLearningRecordRepository.ts';
import { JsonMissionRepository } from '../../src/main/infrastructure/persistence/JsonMissionRepository.ts';
import { JsonNoteRepository } from '../../src/main/infrastructure/persistence/JsonNoteRepository.ts';
import { JsonSelfRatingRepository } from '../../src/main/infrastructure/persistence/JsonSelfRatingRepository.ts';
import { JsonSubjectRepository } from '../../src/main/infrastructure/persistence/JsonSubjectRepository.ts';
import { JsonTopicRepository } from '../../src/main/infrastructure/persistence/JsonTopicRepository.ts';
import { StorageLockManager } from '../../src/main/infrastructure/persistence/StorageLockManager.ts';
import { JsonLearningStateRepository } from '../../src/main/infrastructure/practice/JsonLearningStateRepository.ts';
import { JsonProgressRepository } from '../../src/main/infrastructure/practice/JsonProgressRepository.ts';
import { JsonSessionRepository } from '../../src/main/infrastructure/practice/JsonSessionRepository.ts';
import { appLogger } from '../../src/main/infrastructure/system/SwitchableLogger.ts';
import { idGenerator, systemClock } from '../../src/main/infrastructure/system/SystemClock.ts';
import { FileWorksheets } from '../../src/main/infrastructure/worksheets/FileWorksheets.ts';
import {
  JsonWorksheetRepository,
  writeWorksheet,
} from '../../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts';
import { FakeActor, LIVE_CONVERSATIONS } from './goals.ts';
import { InMemoryMaterialStore } from './materials.ts';
import { testMethods } from './methods.ts';

const eventLog = new JsonlEventLog(appLogger, ibisEventText);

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
  const jobs = new JsonJobRepository(subjects);
  const learning = new JsonLearningStateRepository();
  const sessions = new JsonSessionRepository();
  const content = new JsonContentRepository();
  const files = new FileWorksheets({ print }, { original: async () => null }, { scale: async () => null });
  const afterCommit = new AfterCommitQueue({ debug: () => {}, info: () => {}, warn: () => {}, error: () => {} });
  const deps: WorksheetDeps = {
    worksheets,
    files,
    afterCommit,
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
    learning,
    methods: testMethods,
    ratings: new JsonSelfRatingRepository(),
    records: new JsonLearningRecordRepository(),
    missions: new JsonMissionRepository(),
    notes: new JsonNoteRepository(),
    material: new InMemoryMaterialStore(),
    materials: new JsonMaterialRepository(jobs),
    sessions,
    content,
    jobs,
    planSettings: { read: async () => ({ maxMinutes: 30, freeDays: [], dayLimits: {}, amounts: withSuggestions({}) }) },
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
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: who,
      folder: { missing: false, moving: false },
      locks: new StorageLockManager(),
      participants: [
        subjects,
        topics,
        goals,
        sessions,
        progress,
        learning,
        content,
        jobs,
        files,
        worksheets,
        afterCommit,
      ],
      events: eventLog,
      afterCommitSteps: afterCommit,
    }),
  );
}

type ComposedSheet = z.input<z.ZodObject<typeof composedSheetArgs>>;

export async function createWorksheet(kidId: string, input: ComposedSheet, print?: Print): Promise<WorksheetRecord> {
  const made = await mediator('ibis', print).send(ComposeWorksheetCommand, { kidId, sheet: input });
  return (await import('../../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')).readWorksheet(
    kidId,
    made.id,
  ) as Promise<WorksheetRecord>;
}

export function fallbackWorksheet(kidId: string, input: SheetByRule, print?: Print): Promise<WorksheetRecord> {
  return mediator('kid', print).send(CreateWorksheetCommand, { kidId, ...input });
}

export const mergeCheck = (sheet: WorksheetRecord, answer: unknown): WorksheetItemResult[] =>
  Worksheet.restore('test', JSON.parse(JSON.stringify(sheet))).read(answer);

export async function applyCheck(kidId: string, sheet: WorksheetRecord, answer: unknown) {
  await writeWorksheet(kidId, sheet);
  return mediator('app').send(RecordWorksheetCheckCommand, { kidId, sheetId: sheet.id, answer });
}

export function checkFailed(kidId: string, sheetId: string, error: string) {
  return mediator('app').send(FailWorksheetCheckCommand, { kidId, sheetId, error });
}

export function clarifyItem(kidId: string, sheetId: string, n: number, correct: boolean): Promise<string> {
  return mediator('ibis').send(ClarifyWorksheetItemCommand, { kidId, worksheetId: sheetId, n, correct });
}
