// material.ts – The material use cases as the file tests use them: commands sent through a mediator wired with the
// real repositories (IBIS_HOME), the real job runner (a fake "claude" on PATH answers) and its start after the save.
// Import it after IBIS_HOME is set.
import { z } from 'zod';

import { defineCommand } from '../../src/main/application/abstractions/Mediator.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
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
import { RetryJobCommand, RetryJobCommandHandler } from '../../src/main/application/material/commands/RetryJob.ts';
import {
  WithdrawMaterialCommand,
  WithdrawMaterialCommandHandler,
} from '../../src/main/application/material/commands/WithdrawMaterial.ts';
import type { MaterialDeps } from '../../src/main/application/material/MaterialDeps.ts';
import { exercisesPlace, queueMaterial } from '../../src/main/application/material/queueMaterial.ts';
import { ContentFollowsTopicMerge } from '../../src/main/application/topics/eventHandlers/ContentFollowsTopicMerge.ts';
import { GoalsFollowTopicMerge } from '../../src/main/application/topics/eventHandlers/GoalsFollowTopicMerge.ts';
import { leaveTopic } from '../../src/main/application/topics/leaveTopic.ts';
import type { Job, MaterialEntry, MaterialFile } from '../../src/main/domain/material/types.ts';
import type { TopicEvent } from '../../src/main/domain/topics/events.ts';
import { FileTopicContent } from '../../src/main/infrastructure/content/FileTopicContent.ts';
import { eventLog } from '../../src/main/infrastructure/events/JsonlEventLog.ts';
import { FileJobContent } from '../../src/main/infrastructure/jobs/FileJobContent.ts';
import { inbox, JsonJobRepository } from '../../src/main/infrastructure/jobs/JsonJobRepository.ts';
import { fileMaterialStore, materialList } from '../../src/main/infrastructure/material/FileMaterialStore.ts';
import { JsonMaterialRepository } from '../../src/main/infrastructure/material/JsonMaterialRepository.ts';
import { JsonGoalRepository } from '../../src/main/infrastructure/persistence/JsonGoalRepository.ts';
import { JsonSubjectRepository } from '../../src/main/infrastructure/persistence/JsonSubjectRepository.ts';
import { JsonTopicRepository } from '../../src/main/infrastructure/persistence/JsonTopicRepository.ts';
import { readKidFile, writeKidFile } from '../../src/main/infrastructure/persistence/storage.ts';
import { StorageLockManager } from '../../src/main/infrastructure/persistence/StorageLockManager.ts';
import { newId } from '../../src/main/infrastructure/system/ids.ts';
import { idGenerator, systemClock } from '../../src/main/infrastructure/system/SystemClock.ts';
import { jobRunner } from '../../src/main/presentation/compositionRoot.ts';
import type { MaterialChange, MaterialContext } from '../../src/shared/contracts/inputs.ts';
import { FakeActor } from './goals.ts';

export { materialList };
export const materialOverview = (kidId: string) => fileMaterialStore.overview(kidId);

// Material whose files are in material/ already (the upload itself is UploadMaterial's): queued like an upload.
const ReadFiles = defineCommand<Job>()(
  'ReadFiles',
  z.object({ kidId: z.string(), files: z.array(z.string()), context: z.unknown() }),
  { contentLock: () => true },
);

function mediator(by: 'kid' | 'parents' | 'ibis', notify: () => void = () => {}) {
  const actor = new FakeActor();
  actor.actor = by === 'ibis' ? 'ibis' : 'kid';
  actor.parentsOpen = by === 'parents';
  const jobs = new JsonJobRepository(new FileJobContent());
  const materials = new JsonMaterialRepository(jobs);
  const subjects = new JsonSubjectRepository(),
    topics = new JsonTopicRepository(),
    goals = new JsonGoalRepository();
  const content = new FileTopicContent();
  const deps: MaterialDeps = {
    materials,
    material: fileMaterialStore,
    jobs,
    runner: jobRunner(),
    subjects,
    topics,
    topicContent: content,
    goals,
    clock: systemClock,
    ids: idGenerator,
    actor,
  };
  return createMediator(
    [
      register(AddMaterialTextCommand, new AddMaterialTextCommandHandler(deps)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(deps)),
      register(MakeExercisesCommand, new MakeExercisesCommandHandler(deps)),
      register(RetryJobCommand, new RetryJobCommandHandler(deps)),
      register(WithdrawMaterialCommand, new WithdrawMaterialCommandHandler(deps)),
      register(ReadFiles, {
        handle: (i: { kidId: string; files: string[]; context: unknown }) =>
          queueMaterial(deps, i.kidId, { source: 'file', files: i.files }, 'inbox', i.context as MaterialContext),
      }),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor,
      folder: { missing: false, moving: false },
      locks: new StorageLockManager(),
      participants: [subjects, topics, goals, materials, jobs],
      events: eventLog,
      eventHandlers: [
        new ContentFollowsTopicMerge(content),
        new GoalsFollowTopicMerge(goals),
        new StartQueuedJob(jobRunner(), { news: () => notify() }),
      ],
    }),
  );
}

// The job a command queued: the one that was not in the inbox before.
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

export function withdrawMaterial(kidId: string, materialId: string): Promise<true> {
  return mediator('parents').send(WithdrawMaterialCommand, { kidId, materialId });
}

// The subject and topic of new exercises, checked as MakeExercises does.
export async function checkExercises(kidId: string, subjectId: string, topicId: string) {
  const { subject, topic } = exercisesPlace(
    await new JsonSubjectRepository().read(kidId),
    await new JsonTopicRepository().read(kidId),
    subjectId,
    topicId,
  );
  return { subject, topic: { ...topic.state } };
}

// A material entry written as test setup (its job is written by the test).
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

// The topic a material left may go away now (leaveTopic), in a unit of work of its own.
export async function dropIfEmpty(kidId: string, topicId: string | undefined): Promise<void> {
  const topics = new JsonTopicRepository(),
    goals = new JsonGoalRepository();
  topics.begin(kidId);
  goals.begin(kidId);
  try {
    const book = await topics.load(kidId);
    await leaveTopic(new FileTopicContent(), book, () => goals.load(kidId), topicId);
    for (const e of book.takeEvents() as TopicEvent[])
      if (e.type === 'TopicMerged') (await goals.load(kidId)).followTopicMerge(e.fromId, e.intoId);
    await topics.commit(kidId);
    await goals.commit(kidId);
  } finally {
    topics.end(kidId);
    goals.end(kidId);
  }
}

// The kid adds a subject on the Fächer page (AddSubject).
export async function addSubject(kidId: string, input: { name: string; book?: string; color?: string }) {
  const { AddSubjectCommand, AddSubjectCommandHandler } =
    await import('../../src/main/application/subjects/commands/AddSubject.ts');
  const subjects = new JsonSubjectRepository();
  const actor = new FakeActor();
  const m = createMediator(
    [register(AddSubjectCommand, new AddSubjectCommandHandler({ subjects }))],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor,
      folder: { missing: false, moving: false },
      locks: new StorageLockManager(),
      participants: [subjects],
      events: eventLog,
    }),
  );
  return m.send(AddSubjectCommand, { kidId, ...input });
}
