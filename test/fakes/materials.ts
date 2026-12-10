// materials.ts – In-memory stand-ins for the material entries and the content around them, and the material deps of a
// practice world (its subjects, topics, goals and jobs). materialMediator wires the material use cases through the real
// behaviors for their tests.
import type { IMaterialRepository } from '../../src/main/application/abstractions/IMaterialRepository.ts';
import type { ContentPlace, IMaterialStore } from '../../src/main/application/abstractions/IMaterialStore.ts';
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
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import { MaterialEntry, materialView } from '../../src/main/domain/material/MaterialEntry.ts';
import type { Job, MaterialFile } from '../../src/main/domain/material/types.ts';
import type { MaterialTree } from '../../src/shared/views/material.ts';
import { FakeLocks, RecordingEventLog } from './goals.ts';
import { practiceWorld } from './practice.ts';
import { topic } from './topics.ts';

export class InMemoryMaterialRepository implements IMaterialRepository {
  readonly files: MaterialFile[] = [];
  readonly #jobs: ReturnType<typeof practiceWorld>['jobs'];
  readonly #open = new Map<string, Map<string, MaterialEntry>>();

  constructor(jobs: ReturnType<typeof practiceWorld>['jobs']) {
    this.#jobs = jobs;
  }

  begin(kidId: string): void {
    this.#open.set(kidId, new Map());
  }

  async load(kidId: string, materialId: string): Promise<MaterialEntry | null> {
    const open = this.#open.get(kidId)!;
    const file = this.files.find((e) => e.id === materialId);
    if (!open.has(materialId) && file)
      open.set(materialId, MaterialEntry.restore(kidId, { ...file }, await this.#jobs.load(kidId, file.jobId)));
    return open.get(materialId) ?? null;
  }

  add(entry: MaterialEntry): void {
    this.#jobs.add(entry.job!);
    this.#open.get(entry.id)!.set(entry.file.id, entry);
  }

  async list(): Promise<MaterialFile[]> {
    return this.files.map((e) => ({ ...e }));
  }

  pendingEvents(kidId: string): DomainEvent[] {
    return [...(this.#open.get(kidId)?.values() ?? [])].flatMap((e) => e.takeEvents());
  }

  async commit(kidId: string): Promise<void> {
    for (const entry of this.#open.get(kidId)?.values() ?? []) {
      const at = this.files.findIndex((e) => e.id === entry.file.id);
      if (entry.removed) {
        if (at >= 0) this.files.splice(at, 1);
      } else if (at < 0) this.files.push({ ...entry.file });
    }
  }

  end(kidId: string): void {
    this.#open.delete(kidId);
  }
}

export class InMemoryMaterialStore implements IMaterialStore {
  uploadFails = false;
  removedUploads = 0;
  readonly moved: { materialId: string; to: ContentPlace; tag?: string }[] = [];
  readonly removed: string[] = [];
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

  async moveContent(_kidId: string, materialId: string, to: ContentPlace, tag?: string) {
    this.moved.push({ materialId, to, ...(tag ? { tag } : {}) });
  }

  async removeContent(_kidId: string, materialId: string) {
    this.removed.push(materialId);
  }

  async subjectUsed() {
    return false;
  }

  async stumblingBlocksGiven() {
    return new Set<string>();
  }
}

export function materialWorld(w: ReturnType<typeof practiceWorld>) {
  const materials = new InMemoryMaterialRepository(w.jobs);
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
    topicContent: w.content,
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
      participants: [w.subjects, w.topics, w.goals, w.progress, mw.materials, w.jobs, w.practices],
      events,
      eventHandlers: [...w.eventHandlers, new StartQueuedJob(jobs, { news() {} })],
    }),
  );
  w.topics.topics.push(topic('tp-a'));
  const raised = () => events.written.flatMap((e) => e.events.map((x) => x.type));
  return { w, mw, mediator, events, raised, started, order };
}
