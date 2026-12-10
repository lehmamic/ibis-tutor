// StartQueuedJob.ts – A job was queued (JobQueued): once the command is saved, Claude starts on it in the
// background, and the window loads its area again when the job is done. The job file is on disk with status
// "running" before this runs, so a start that fails is only logged: the next app start resumes the job.
import type { JobQueued } from "../../../domain/material/events.ts";
import type { IDomainEventHandler } from "../../abstractions/IDomainEventHandler.ts";
import type { IJobs } from "../../abstractions/IJobs.ts";
import type { IWindow } from "../../abstractions/IWindow.ts";

export class StartQueuedJob implements IDomainEventHandler<JobQueued> {
  readonly type = "JobQueued";
  readonly afterCommit = true;
  private readonly jobs: Pick<IJobs, "start">;
  private readonly window: IWindow;

  constructor(jobs: Pick<IJobs, "start">, window: IWindow) {
    this.jobs = jobs;
    this.window = window;
  }

  async handle(kidId: string, event: JobQueued): Promise<void> {
    this.window.news(event.news);
    this.jobs.start(kidId, event.jobId, () => this.window.news(event.news));
  }
}
