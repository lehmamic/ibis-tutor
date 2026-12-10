// subjects.ts – An in-memory stand-in for the subject repository. The list lives where the test wants it (get/set),
// so a world can share it with the practice record or the job content.
import type { ISubjectRepository } from '../../src/main/application/abstractions/ISubjectRepository.ts';
import type { Subject } from '../../src/main/domain/kids/types.ts';
import { type SubjectFiles, SubjectList } from '../../src/main/domain/subjects/SubjectList.ts';
import { AggregateSessions } from '../../src/main/infrastructure/persistence/AggregateSessions.ts';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export const subject = (id: string, name = id, over: Partial<Subject> = {}): Subject => ({
  id,
  name,
  color: '',
  book: '',
  level: 1,
  stumblingBlocks: [],
  material: 0,
  ...over,
});

export class InMemorySubjectRepository
  extends AggregateSessions<SubjectFiles, SubjectList>
  implements ISubjectRepository
{
  protected readonly fileNames: readonly 'subjects'[] = ['subjects'];
  readonly #get: () => Subject[];
  readonly #set: (subjects: Subject[]) => void;
  writes = 0;

  constructor(store?: { get: () => Subject[]; set: (subjects: Subject[]) => void }) {
    super();
    let own: Subject[] = [];
    this.#get = store?.get ?? (() => own);
    this.#set =
      store?.set ??
      ((s) => {
        own = s;
      });
  }

  get subjects(): Subject[] {
    return this.#get();
  }

  set subjects(subjects: Subject[]) {
    this.#set(subjects);
  }

  protected async readFiles(): Promise<SubjectFiles> {
    return { subjects: copy(this.#get()) };
  }

  protected async writeFile(_kidId: string, _name: 'subjects', content: Subject[]): Promise<void> {
    this.writes++;
    this.#set(copy(content));
  }

  protected restore(kidId: string, files: SubjectFiles): SubjectList {
    return SubjectList.restore(kidId, files.subjects);
  }

  async exists(_kidId: string, subjectId: string): Promise<boolean> {
    return this.#get().some((s) => s.id === subjectId);
  }

  async create(_kidId: string, subjects: Subject[]): Promise<void> {
    this.#set(copy(subjects));
  }
}
