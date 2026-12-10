import type { IMaterialStore } from '../../src/main/application/abstractions/IMaterialStore.ts';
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
  UploadMaterialCommand,
  UploadMaterialCommandHandler,
} from '../../src/main/application/material/commands/UploadMaterial.ts';
import {
  WithdrawMaterialCommand,
  WithdrawMaterialCommandHandler,
} from '../../src/main/application/material/commands/WithdrawMaterial.ts';
import type { MaterialDeps } from '../../src/main/application/material/MaterialDeps.ts';
import { materialView } from '../../src/main/domain/material/MaterialEntry.ts';
import type { Job, MaterialFile } from '../../src/main/domain/material/types.ts';
import type { MaterialTree } from '../../src/shared/views/material.ts';
import { FakeLocks, RecordingEventLog } from './goals.ts';
import { practiceWorld } from './practice.ts';
import { topic } from './topics.ts';

export class InMemoryMaterialStore implements IMaterialStore {
  uploadFails = false;
  removedUploads = 0;
  jobs: () => Job[] = () => [];
  files: () => MaterialFile[] = () => [];

  async list() {
    return this.files().map((e) =>
      materialView(
        e,
        this.jobs().find((j) => j.id === e.jobId),
      ),
    );
  }

  async overview(): Promise<MaterialTree> {
    return [];
  }

  async saveUpload(_kidId: string, files: { name: string }[]) {
    if (this.uploadFails) throw new Error('upload failed');
    return {
      names: files.map((f, i) => `${i + 1}~${f.name}`),
      remove: async () => {
        this.removedUploads++;
      },
    };
  }

  async subjectUsed() {
    return false;
  }

  async stumblingBlocksGiven() {
    return new Set<string>();
  }
}

export function materialWorld(w: ReturnType<typeof practiceWorld>) {
  const materials = w.content.materials;
  const store = new InMemoryMaterialStore();
  store.jobs = () => [...w.jobs.files.values()];
  store.files = () => materials.files;
  const deps: MaterialDeps = {
    materials,
    material: store,
    jobs: w.jobs,
    runner: { inbox: async () => [...w.jobs.files.values()] },
    subjects: w.subjects,
    topics: w.topics,
    content: w.content.repository,
    usage: w.content.usage,
    goals: w.goals,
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
      register(AddMaterialTextCommand, new AddMaterialTextCommandHandler(d)),
      register(MakeExercisesCommand, new MakeExercisesCommandHandler(d)),
      register(RetryJobCommand, new RetryJobCommandHandler(d)),
      register(CorrectMaterialCommand, new CorrectMaterialCommandHandler(d)),
      register(WithdrawMaterialCommand, new WithdrawMaterialCommandHandler(d)),
    ],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [
        w.subjects,
        w.topics,
        w.goals,
        w.progress,
        mw.materials,
        w.content.repository,
        w.jobs,
        w.practices,
      ],
      events,
      eventHandlers: [...w.eventHandlers, new StartQueuedJob(jobs, { news() {} })],
    }),
  );
  w.topics.topics.push(topic('tp-a'));
  const raised = () => events.written.flatMap((e) => e.events.map((x) => x.type));
  return { w, mw, mediator, events, raised, started, order };
}
