import { z } from 'zod';

import { defineCommand } from '../../src/main/application/abstractions/Mediator.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import { ibisEventText } from '../../src/main/application/conversation/eventText.ts';
import { RetryJobCommand, RetryJobCommandHandler } from '../../src/main/application/jobs/commands/RetryJob.ts';
import { StartQueuedJob } from '../../src/main/application/jobs/eventHandlers/StartQueuedJob.ts';
import {
  AddMaterialTextCommand,
  AddMaterialTextCommandHandler,
} from '../../src/main/application/material/commands/AddMaterialText.ts';
import {
  CorrectMaterialCommand,
  CorrectMaterialCommandHandler,
} from '../../src/main/application/material/commands/CorrectMaterial.ts';
import {
  MakeExercisesCommand,
  MakeExercisesCommandHandler,
} from '../../src/main/application/material/commands/MakeExercises.ts';
import {
  WithdrawMaterialCommand,
  WithdrawMaterialCommandHandler,
} from '../../src/main/application/material/commands/WithdrawMaterial.ts';
import type { MaterialDeps } from '../../src/main/application/material/MaterialDeps.ts';
import { GetMaterialOverviewQueryHandler } from '../../src/main/application/material/queries/GetMaterialOverview.ts';
import { ListMaterialQueryHandler } from '../../src/main/application/material/queries/ListMaterial.ts';
import { exercisesPlace, queueMaterial } from '../../src/main/application/material/queueMaterial.ts';
import {
  MoveMaterialCommand,
  MoveMaterialCommandHandler,
} from '../../src/main/application/topics/commands/MoveMaterial.ts';
import { ContentFollowsTopicMerge } from '../../src/main/application/topics/eventHandlers/ContentFollowsTopicMerge.ts';
import { GoalsFollowTopicMerge } from '../../src/main/application/topics/eventHandlers/GoalsFollowTopicMerge.ts';
import { leaveTopic } from '../../src/main/application/topics/leaveTopic.ts';
import type { Session } from '../../src/main/domain/kids/types.ts';
import type { Job, MaterialEntry, MaterialFile } from '../../src/main/domain/material/types.ts';
import type { TopicEvent } from '../../src/main/domain/topics/events.ts';
import { JsonContentRepository } from '../../src/main/infrastructure/content/JsonContentRepository.ts';
import { JsonlEventLog } from '../../src/main/infrastructure/events/JsonlEventLog.ts';
import { inbox, JsonJobRepository } from '../../src/main/infrastructure/jobs/JsonJobRepository.ts';
import { FileMaterialStore } from '../../src/main/infrastructure/material/FileMaterialStore.ts';
import { JsonMaterialRepository } from '../../src/main/infrastructure/material/JsonMaterialRepository.ts';
import { JsonGoalRepository } from '../../src/main/infrastructure/persistence/JsonGoalRepository.ts';
import { JsonLessonRepository } from '../../src/main/infrastructure/persistence/JsonLessonRepository.ts';
import { JsonReferenceRepository } from '../../src/main/infrastructure/persistence/JsonReferenceRepository.ts';
import { JsonSubjectRepository } from '../../src/main/infrastructure/persistence/JsonSubjectRepository.ts';
import { JsonTopicRepository } from '../../src/main/infrastructure/persistence/JsonTopicRepository.ts';
import { readKidFile, writeKidFile } from '../../src/main/infrastructure/persistence/storage.ts';
import { StorageLockManager } from '../../src/main/infrastructure/persistence/StorageLockManager.ts';
import { runningPractices } from '../../src/main/infrastructure/practice/FileRunningPractices.ts';
import { JsonSessionRepository } from '../../src/main/infrastructure/practice/JsonSessionRepository.ts';
import { JsonRepresentationLibrary } from '../../src/main/infrastructure/representations/JsonRepresentationLibrary.ts';
import { newId } from '../../src/main/infrastructure/system/ids.ts';
import { appLogger } from '../../src/main/infrastructure/system/SwitchableLogger.ts';
import { idGenerator, systemClock } from '../../src/main/infrastructure/system/SystemClock.ts';
import { JsonWorksheetRepository } from '../../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts';
import { jobWorker } from '../../src/main/presentation/compositionRoot.ts';
import type { MaterialChange, MaterialContext } from '../../src/shared/contracts/inputs.ts';
import { FakeActor, LIVE_CONVERSATIONS } from './goals.ts';

const eventLog = new JsonlEventLog(appLogger, ibisEventText);

function readDeps(): MaterialDeps {
  const subjects = new JsonSubjectRepository();
  const jobs = new JsonJobRepository(subjects);
  const materials = new JsonMaterialRepository(jobs);
  const sessions = new JsonSessionRepository();
  return {
    materials,
    material: new FileMaterialStore(),
    library: new JsonRepresentationLibrary(),
    mode: { isAdults: () => false },
    jobs,
    subjects,
    topics: new JsonTopicRepository(),
    content: new JsonContentRepository(),
    lessons: new JsonLessonRepository(),
    references: new JsonReferenceRepository(),
    worksheets: new JsonWorksheetRepository(),
    practices: runningPractices,
    goals: new JsonGoalRepository(),
    sessions,
    clock: systemClock,
    ids: idGenerator,
    actor: new FakeActor(),
  };
}

export const materialList = (kidId: string) => new ListMaterialQueryHandler(readDeps()).handle({ kidId });
export const materialOverview = (kidId: string) => new GetMaterialOverviewQueryHandler(readDeps()).handle({ kidId });

const ReadFiles = defineCommand<Job>()(
  'ReadFiles',
  z.object({ kidId: z.string(), files: z.array(z.string()), context: z.unknown() }),
  { contentLock: () => true },
);

export class GoalsThatFail extends JsonGoalRepository {
  override load(): never {
    throw new Error('the goals cannot be read');
  }
}

function mediator(
  by: 'kid' | 'parents' | 'ibis',
  notify: () => void = () => {},
  goals: JsonGoalRepository = new JsonGoalRepository(),
) {
  const actor = new FakeActor();
  actor.actor = by === 'ibis' ? 'ibis' : 'kid';
  actor.parentsOpen = by === 'parents';
  const subjects = new JsonSubjectRepository(),
    topics = new JsonTopicRepository();
  const jobs = new JsonJobRepository(subjects);
  const materials = new JsonMaterialRepository(jobs);
  const content = new JsonContentRepository();
  const sessions = new JsonSessionRepository();
  const worksheets = new JsonWorksheetRepository();
  const lessons = new JsonLessonRepository();
  const references = new JsonReferenceRepository();
  const materialFiles = new FileMaterialStore();
  const library = new JsonRepresentationLibrary();
  const deps: MaterialDeps = {
    materials,
    material: materialFiles,
    library,
    mode: { isAdults: () => false },
    jobs,
    subjects,
    topics,
    content,
    lessons,
    references,
    worksheets,
    practices: runningPractices,
    goals,
    sessions,
    clock: systemClock,
    ids: idGenerator,
    actor,
  };
  const topicDeps = { topics, goals, content, worksheets, practices: runningPractices, materials, jobs };
  return createMediator(
    [
      register(AddMaterialTextCommand, new AddMaterialTextCommandHandler(deps)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(deps)),
      register(MakeExercisesCommand, new MakeExercisesCommandHandler(deps)),
      register(RetryJobCommand, new RetryJobCommandHandler(deps)),
      register(WithdrawMaterialCommand, new WithdrawMaterialCommandHandler(deps)),
      register(MoveMaterialCommand, new MoveMaterialCommandHandler(topicDeps)),
      register(ReadFiles, {
        handle: (i: { kidId: string; files: string[]; context: unknown }) =>
          queueMaterial(deps, i.kidId, { source: 'file', files: i.files }, 'inbox', i.context as MaterialContext),
      }),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor,
      folder: { missing: false, moving: false },
      locks: new StorageLockManager(),
      participants: [
        library,
        subjects,
        topics,
        goals,
        materialFiles,
        materials,
        content,
        lessons,
        references,
        jobs,
        worksheets,
      ],
      events: eventLog,
      eventHandlers: [
        new ContentFollowsTopicMerge(content, jobs),
        new GoalsFollowTopicMerge(goals),
        new StartQueuedJob(jobWorker(), { news: () => notify(), jobEnded() {} }),
      ],
    }),
  );
}

async function queued(kidId: string, send: () => Promise<unknown>): Promise<Job> {
  const before = new Set((await inbox(kidId)).map((j) => j.id));
  await send();
  return (await inbox(kidId)).find((j) => !before.has(j.id))!;
}

export function readMaterial(
  kidId: string,
  files: string[],
  notify: () => void,
  context?: MaterialContext,
): Promise<Job> {
  return queued(kidId, () => mediator('kid', notify).send(ReadFiles, { kidId, files, context }));
}

export function addMaterialText(
  kidId: string,
  text: string,
  notify: () => void,
  context?: MaterialContext,
): Promise<Job> {
  return queued(kidId, () => mediator('kid', notify).send(AddMaterialTextCommand, { kidId, text, context }));
}

export function makeExercises(kidId: string, subjectId: string, notify: () => void, topicId: string): Promise<Job> {
  return queued(kidId, () => mediator('kid', notify).send(MakeExercisesCommand, { kidId, subjectId, topicId }));
}

export function retryJob(kidId: string, jobId: string, notify: () => void): Promise<true> {
  return mediator('kid', notify).send(RetryJobCommand, { kidId, jobId });
}

export function correctMaterial(
  kidId: string,
  materialId: string,
  change: MaterialChange,
  parents: boolean,
): Promise<MaterialEntry> {
  return mediator(parents ? 'parents' : 'kid').send(CorrectMaterialCommand, { kidId, materialId, change });
}

export function withdrawMaterial(kidId: string, materialId: string, goals?: JsonGoalRepository): Promise<true> {
  return mediator('parents', undefined, goals).send(WithdrawMaterialCommand, { kidId, materialId });
}

export function moveMaterial(
  kidId: string,
  materialId: string,
  topicId: string,
  goals?: JsonGoalRepository,
): Promise<void> {
  return mediator('kid', undefined, goals).send(MoveMaterialCommand, { kidId, materialId, topicId });
}

export async function checkExercises(kidId: string, subjectId: string, topicId: string) {
  const { subject, topic } = exercisesPlace(
    await new JsonSubjectRepository().read(kidId),
    await new JsonTopicRepository().read(kidId),
    subjectId,
    topicId,
  );
  return { subject, topic: { ...topic.state } };
}

export async function addEntryNow(
  kidId: string,
  source: { source: 'file' | 'text'; files?: string[]; text?: string },
  jobId: string,
): Promise<MaterialFile> {
  const entry: MaterialFile = {
    id: newId('m'),
    source: source.source,
    files: source.files ?? [],
    ...(source.text ? { text: source.text } : {}),
    jobId,
    created: new Date().toISOString(),
  };
  await writeKidFile(kidId, 'material.json', [...(await readKidFile(kidId, 'material.json', [])), entry]);
  return entry;
}

export async function dropIfEmpty(kidId: string, topicId: string | undefined): Promise<void> {
  const topics = new JsonTopicRepository(),
    goals = new JsonGoalRepository(),
    content = new JsonContentRepository();
  const worksheets = new JsonWorksheetRepository();
  const use = {
    content,
    jobs: new JsonJobRepository(new JsonSubjectRepository()),
    worksheets,
    practices: runningPractices,
  };
  topics.begin(kidId);
  goals.begin(kidId);
  content.begin(kidId);
  worksheets.begin(kidId);
  try {
    const book = await topics.load(kidId);
    await leaveTopic(use, book, () => goals.load(kidId), topicId);
    for (const e of book.takeEvents() as TopicEvent[])
      if (e.type === 'TopicMerged') (await goals.load(kidId)).followTopicMerge(e.fromId, e.intoId);
    await topics.commit(kidId);
    await goals.commit(kidId);
  } finally {
    topics.end(kidId);
    goals.end(kidId);
    content.end(kidId);
    worksheets.end(kidId);
  }
}

export async function addSubject(kidId: string, input: { name: string; book?: string; color?: string }) {
  const { AddSubjectCommand, AddSubjectCommandHandler } =
    await import('../../src/main/application/subjects/commands/AddSubject.ts');
  const subjects = new JsonSubjectRepository();
  const actor = new FakeActor();
  const m = createMediator(
    [register(AddSubjectCommand, new AddSubjectCommandHandler({ subjects }))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor,
      folder: { missing: false, moving: false },
      locks: new StorageLockManager(),
      participants: [subjects],
      events: eventLog,
    }),
  );
  return m.send(AddSubjectCommand, { kidId, ...input });
}

export async function saveSession(kidId: string, session: Session): Promise<string> {
  const sessions = new JsonSessionRepository();
  sessions.begin(kidId);
  try {
    const file = sessions.add(kidId, session);
    await sessions.commit(kidId);
    return file;
  } finally {
    sessions.end(kidId);
  }
}
