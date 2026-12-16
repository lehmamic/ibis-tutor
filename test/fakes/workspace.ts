import type { WorkspaceDeps } from '../../src/main/application/workspace/WorkspaceDeps.ts';
import type { DomainEvent } from '../../src/main/domain/DomainEvent.ts';
import { LearningRecordLog } from '../../src/main/domain/records/LearningRecordLog.ts';
import type { LearningRecord } from '../../src/main/domain/records/types.ts';
import { Glossary } from '../../src/main/domain/workspace/Glossary.ts';
import { MissionBook } from '../../src/main/domain/workspace/MissionBook.ts';
import { NoteBook } from '../../src/main/domain/workspace/NoteBook.ts';
import { SourceNotes } from '../../src/main/domain/workspace/SourceNotes.ts';
import type { GlossaryTerm, Note, SourceNotesFile } from '../../src/main/domain/workspace/types.ts';
import { OneFileSessions } from '../../src/main/infrastructure/persistence/OneFileSessions.ts';
import { testMethods } from './methods.ts';
import type { practiceWorld } from './practice.ts';

type Aggregate<K extends string, T> = { takeEvents(): DomainEvent[]; toFiles(): Record<K, T> };

export class InMemoryOneFile<K extends string, T, A extends Aggregate<K, T>> extends OneFileSessions<K, T, A> {
  readonly files = new Map<string, T>();
  readonly #empty: () => T;

  constructor(key: K, restore: (kidId: string, value: T) => A, empty: () => T) {
    super(key, restore);
    this.#empty = empty;
  }

  of(kidId: string): T {
    return this.files.get(kidId) ?? this.#empty();
  }

  protected async readValue(kidId: string): Promise<T> {
    return structuredClone(this.of(kidId));
  }

  protected async writeValue(kidId: string, value: T): Promise<void> {
    this.files.set(kidId, structuredClone(value));
  }
}

export function workspaceRepositories() {
  return {
    missions: new InMemoryOneFile('missions', MissionBook.restore, () => ({})),
    glossary: new InMemoryOneFile('glossary', Glossary.restore, (): GlossaryTerm[] => []),
    sources: new InMemoryOneFile('sources', SourceNotes.restore, (): SourceNotesFile => ({
      purposes: {},
      gaps: [],
      contacts: [],
    })),
    notes: new InMemoryOneFile('notes', NoteBook.restore, (): Note[] => []),
    records: new InMemoryOneFile('records', LearningRecordLog.restore, (): LearningRecord[] => []),
  };
}

export type WorkspaceRepositories = ReturnType<typeof workspaceRepositories>;

export function workspaceDeps(
  w: ReturnType<typeof practiceWorld>,
  repos: WorkspaceRepositories,
  profiles: WorkspaceDeps['profiles'],
  clock: WorkspaceDeps['clock'] = w.deps.clock,
): WorkspaceDeps {
  return {
    ...repos,
    topics: w.topics,
    methods: testMethods,
    subjects: w.subjects,
    profiles,
    materials: w.content.materials,
    jobs: w.jobs,
    content: w.content.repository,
    practices: w.practices,
    clock,
    ids: w.deps.ids,
  };
}

export const workspaceParticipants = (repos: WorkspaceRepositories) => [
  repos.missions,
  repos.glossary,
  repos.sources,
  repos.notes,
  repos.records,
];
