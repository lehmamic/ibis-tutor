// ApproveJob.ts – Adults approve their own material: when a job is read, and at the start for material that still
// waits (the mode was «kids» before, or the app stopped in between). Only in the adults mode and only for the adults'
// profile; a kid's material always waits for the parents. Without a fitting subject it gets a new one: the name
// Claude suggested, else its first topic (shared/newSubject.ts). Returns false when nothing was approved.
import { z } from "zod";
import { newSubjectName } from "../../../../shared/views/newSubject.ts";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import { kidId } from "../../goals/schemas.ts";
import type { JobDeps } from "../JobDeps.ts";
import { decideJob } from "../decide.ts";

export const JOB_ID = z.string().regex(/^job-\d+$/, "a job id looks like job-<number>");

const schema = z.object({ kidId, jobId: JOB_ID });
type Input = z.output<typeof schema>;

export const ApproveJobCommand = defineCommand<boolean>()("ApproveJob", schema, { contentLock: () => true });

export class ApproveJobCommandHandler implements RequestHandler<Input, boolean> {
  private readonly deps: JobDeps;

  constructor(deps: JobDeps) {
    this.deps = deps;
  }

  async handle({ kidId, jobId }: Input): Promise<boolean> {
    if (!this.deps.mode.isAdults() || !this.deps.mode.isAdultProfile(kidId)) return false;
    const job = await this.deps.jobs.load(kidId, jobId);
    if (!job?.isWaiting || job.state.kind === "worksheet-check") return false;
    return decideJob(this.deps, kidId, jobId, true, { name: newSubjectName(job.state), color: "" });
  }
}
