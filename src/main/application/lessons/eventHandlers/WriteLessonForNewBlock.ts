import type { PracticeFinished } from '../../../domain/practice/events.ts';
import type { WorksheetDiagnosed } from '../../../domain/worksheets/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import { loadTopicBlocks } from '../../methods/topicBlocks.ts';
import type { LessonDeps } from '../LessonDeps.ts';
import { writeAhead } from '../writeAhead.ts';

type BlockEvent = PracticeFinished | WorksheetDiagnosed;

// Why one lesson per event: each is a long Claude call; the next practice or sheet brings the next one.
export class WriteLessonForNewBlock implements IDomainEventHandler<BlockEvent> {
  readonly type: BlockEvent['type'];
  private readonly deps: LessonDeps;

  constructor(deps: LessonDeps, type: BlockEvent['type']) {
    this.deps = deps;
    this.type = type;
  }

  async handle(kidId: string, _event: BlockEvent): Promise<void> {
    const [book, content, subjects] = await Promise.all([
      this.deps.topics.current(kidId),
      this.deps.content.read(kidId),
      this.deps.subjects.current(kidId),
    ]);
    const topics = book.list();
    const blocks = await loadTopicBlocks(this.deps, kidId, { topics, content, subjects: subjects.list() });
    for (const [topicId, history] of blocks)
      for (const block of history.active) if (await writeAhead(this.deps, kidId, topicId, 'block', block.label)) return;
  }
}
