import type { IMaterialStore } from '../../src/main/application/abstractions/IMaterialStore.ts';
import type { IUnitOfWorkParticipant } from '../../src/main/application/abstractions/IUnitOfWork.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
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
  RemoveMaterialFileCommand,
  RemoveMaterialFileCommandHandler,
} from '../../src/main/application/material/commands/RemoveMaterialFile.ts';
import {
  ReplaceMaterialFileCommand,
  ReplaceMaterialFileCommandHandler,
} from '../../src/main/application/material/commands/ReplaceMaterialFile.ts';
import {
  UploadHomeworkCommand,
  UploadHomeworkCommandHandler,
} from '../../src/main/application/material/commands/UploadHomework.ts';
import {
  UploadMaterialCommand,
  UploadMaterialCommandHandler,
} from '../../src/main/application/material/commands/UploadMaterial.ts';
import {
  WithdrawMaterialCommand,
  WithdrawMaterialCommandHandler,
} from '../../src/main/application/material/commands/WithdrawMaterial.ts';
import type { MaterialDeps } from '../../src/main/application/material/MaterialDeps.ts';
import {
  GetMaterialPreviewQuery,
  GetMaterialPreviewQueryHandler,
} from '../../src/main/application/material/queries/GetMaterialPreview.ts';
import {
  GetPhotoReadingQuery,
  GetPhotoReadingQueryHandler,
} from '../../src/main/application/material/queries/GetPhotoReading.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import { FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from './goals.ts';
import { practiceWorld } from './practice.ts';
import { topic } from './topics.ts';

export class InMemoryMaterialStore implements IMaterialStore, IUnitOfWorkParticipant {
  readonly saved: string[] = [];
  readonly #open = new Map<string, string[]>();

  begin(kidId: string): void {
    this.#open.set(kidId, []);
  }

  addUpload(kidId: string, files: { name: string }[]): string[] {
    const pending = this.#open.get(kidId);
    if (!pending) throw new Error('only inside a command');
    const names = files.map((f, i) => `${i + 1}~${f.name}`);
    pending.push(...names);
    return names;
  }

  async preview(_kidId: string, file: string): Promise<string | null> {
    return file.endsWith('.jpg') ? 'data:image/jpeg;base64,AA==' : null;
  }

  readonly originals = new Map<string, Uint8Array>();

  addOriginal(kidId: string, name: string, bytes: Uint8Array): void {
    const pending = this.#open.get(kidId);
    if (!pending) throw new Error('only inside a command');
    this.originals.set(name, bytes);
  }

  async original(_kidId: string, name: string): Promise<string | null> {
    return this.originals.has(name) ? 'data:image/png;base64,AA==' : null;
  }

  async originalBytes(_kidId: string, name: string): Promise<Uint8Array | null> {
    return this.originals.get(name) ?? null;
  }

  pendingEvents(): DomainEvent[] {
    return [];
  }

  async commit(kidId: string): Promise<void> {
    this.saved.push(...(this.#open.get(kidId)?.splice(0) ?? []));
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
  }
}

export function materialWorld(w: ReturnType<typeof practiceWorld>) {
  const materials = w.content.materials;
  const store = w.material;
  const deps: MaterialDeps = {
    materials,
    material: store,
    library: w.library,
    mode: { isAdults: () => false },
    jobs: w.jobs,
    subjects: w.subjects,
    topics: w.topics,
    content: w.content.repository,
    lessons: w.lessons,
    references: w.references,
    worksheets: w.content.worksheets,
    practices: w.content.practices,
    goals: w.goals,
    sessions: w.sessions,
    clock: w.deps.clock,
    ids: w.deps.ids,
    actor: w.actor,
  };
  return { materials, store, materialDeps: deps };
}

export function materialMediator() {
  const w = practiceWorld();
  const mw = materialWorld(w);
  const events = new RecordingEventLog();
  const started: string[] = [];
  const order: string[] = [];
  const commit = w.jobs.commit.bind(w.jobs);
  w.jobs.commit = async (kidId: string) => {
    order.push('commit');
    await commit(kidId);
  };
  const jobs = {
    start: (_kidId: string, jobId: string) => {
      order.push('start');
      started.push(jobId);
    },
  };
  const d = mw.materialDeps;
  const mediator = createMediator(
    [
      register(UploadMaterialCommand, new UploadMaterialCommandHandler(d)),
      register(UploadHomeworkCommand, new UploadHomeworkCommandHandler(d)),
      register(GetPhotoReadingQuery, new GetPhotoReadingQueryHandler(d)),
      register(AddMaterialTextCommand, new AddMaterialTextCommandHandler(d)),
      register(MakeExercisesCommand, new MakeExercisesCommandHandler(d)),
      register(RetryJobCommand, new RetryJobCommandHandler(d)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(d)),
      register(WithdrawMaterialCommand, new WithdrawMaterialCommandHandler(d)),
      register(RemoveMaterialFileCommand, new RemoveMaterialFileCommandHandler(d)),
      register(ReplaceMaterialFileCommand, new ReplaceMaterialFileCommandHandler(d)),
      register(GetMaterialPreviewQuery, new GetMaterialPreviewQueryHandler(d)),
    ],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [
        w.library,
        w.subjects,
        w.topics,
        w.goals,
        w.progress,
        mw.store,
        mw.materials,
        w.content.repository,
        w.lessons,
        w.references,
        w.jobs,
        w.practices,
      ],
      events,
      eventHandlers: [...w.eventHandlers, new StartQueuedJob(jobs, { news() {}, jobEnded() {} })],
    }),
  );
  w.topics.topics.push(topic('tp-a'));
  const raised = () => events.written.flatMap((e) => e.events.map((x) => x.type));
  return { w, mw, mediator, events, raised, started, order };
}
