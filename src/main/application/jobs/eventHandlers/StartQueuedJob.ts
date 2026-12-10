import type { JobQueued } from '../../../domain/material/events.ts';
import type { IDomainEventHandler } from '../../abstractions/IDomainEventHandler.ts';
import type { IJobs } from '../../abstractions/IJobs.ts';
import type { IWindow } from '../../abstractions/IWindow.ts';

export class StartQueuedJob implements IDomainEventHandler<JobQueued> {
  readonly type = 'JobQueued';
  // Why after commit: the job file is on disk as "running" first, so a failed start is only logged; the next
  // app start resumes the job.
  readonly afterCommit = true;
  private readonly jobs: Pick<IJobs, 'start'>;
  private readonly window: IWindow;

  constructor(jobs: Pick<IJobs, 'start'>, window: IWindow) {
    this.jobs = jobs;
    this.window = window;
  }

  async handle(kidId: string, event: JobQueued): Promise<void> {
    this.window.news(event.news);
    this.jobs.start(kidId, event.jobId, () => this.window.news(event.news));
  }
}
