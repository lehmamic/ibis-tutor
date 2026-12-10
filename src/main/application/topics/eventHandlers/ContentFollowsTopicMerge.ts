import type { TopicMerged } from '../../../domain/topics/events.ts';
import type { IContentRepository } from '../../abstractions/IContentRepository.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { IJobRepository } from '../../abstractions/IJobRepository.ts';

export class ContentFollowsTopicMerge implements IDomainEventHandler<TopicMerged> {
  readonly type = 'TopicMerged';
  private readonly content: IContentRepository;
  private readonly jobs: IJobRepository;

  constructor(content: IContentRepository, jobs: IJobRepository) {
    this.content = content;
    this.jobs = jobs;
  }

  async handle(kidId: string, event: TopicMerged): Promise<void> {
    (await this.content.load(kidId)).retag({ topics: [event.fromId] }, event.intoId);
    for (const job of await this.jobs.loadAll(kidId)) {
      // Why running jobs are skipped: the runner saves its result later and would overwrite this change; the job
      // finds the merged topic through TopicBook.canonical when it is approved, as worksheets do.
      if (job.state.topicId !== event.fromId || job.state.status === 'running') continue;
      job.settleTopic(event.intoId);
      await this.jobs.save(job);
    }
  }
}
