import type { PracticeFinished } from '../../../domain/practice/events.ts';
import type { WorksheetDiagnosed } from '../../../domain/worksheets/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import { BLOCK_HISTORY_SESSIONS, type TopicBlocks, topicBlocks } from '../../methods/topicBlocks.ts';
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
    const blocks = await this.blocksInCommand(kidId);
    if (!blocks) return;
    for (const [topicId, history] of blocks)
      for (const block of history.active) if (await writeAhead(this.deps, kidId, topicId, 'block', block.label)) return;
  }

  // Why the staged session and jobs: the practice or sheet that raised the event is not saved yet.
  private async blocksInCommand(kidId: string): Promise<TopicBlocks | undefined> {
    try {
      const [book, content, subjects, saved, jobs] = await Promise.all([
        this.deps.topics.current(kidId),
        this.deps.content.read(kidId),
        this.deps.subjects.current(kidId),
        this.deps.sessions.recent(kidId, BLOCK_HISTORY_SESSIONS),
        this.deps.jobs.loadAll(kidId),
      ]);
      return topicBlocks({
        topics: book.list(),
        content,
        subjects: subjects.list(),
        sessions: [...saved, ...this.deps.sessions.added(kidId)],
        jobs: jobs.map((j) => j.state),
      });
    } catch (e) {
      this.deps.logger.warn('jobs', 'lesson.notWrittenAhead', { kid: kidId, why: 'block' }, e);
      return undefined;
    }
  }
}
