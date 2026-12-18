import type { ISubjectRepository } from '../../src/main/application/abstractions/ISubjectRepository.ts';
import type { RequestHandler, RequestType } from '../../src/main/application/abstractions/Mediator.ts';
import { createMediator, register } from '../../src/main/application/behaviors/createMediator.ts';
import { standardBehaviors } from '../../src/main/application/behaviors/index.ts';
import type { SubjectDeps } from '../../src/main/application/subjects/SubjectDeps.ts';
import type { Subject } from '../../src/main/domain/kids/types.ts';
import { type SubjectFiles, SubjectList } from '../../src/main/domain/subjects/SubjectList.ts';
import { AggregateSessions } from '../../src/main/infrastructure/persistence/AggregateSessions.ts';
import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from './goals.ts';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export const subject = (id: string, name = id, over: Partial<Subject> = {}): Subject => ({
  id,
  name,
  color: '',
  book: '',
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

export function subjectMediator<I, R, Raw>(
  subjects: Subject[],
  type: RequestType<I, R, Raw>,
  handler: (deps: SubjectDeps) => RequestHandler<I, R>,
) {
  const repository = new InMemorySubjectRepository();
  repository.subjects = subjects;
  const actor = new FakeActor();
  actor.parentsOpen = true;
  const mediator = createMediator(
    [register(type, handler({ subjects: repository }))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [repository],
      events: new RecordingEventLog(),
    }),
  );
  return { subjects: repository, actor, send: (input: Raw) => mediator.send(type, input) };
}
