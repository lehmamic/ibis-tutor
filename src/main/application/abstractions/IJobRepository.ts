// IJobRepository.ts – The jobs in the kid's inbox (inbox/<id>.json). A job is content, no aggregate yet. save only
// stages it: commit writes an approved job's words and tasks (IJobContent.addToPractice) and then the job, under the
// content lock. It commits after the topics, so an approved job never points to a topic that is not saved. The jobs
// a command loaded hand out the events they raised.
import type { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IJobRepository extends IUnitOfWorkParticipant {
  // null: no such job (or a broken file).
  load(kidId: string, jobId: string): Promise<MaterialJob<Job> | null>;
  save(job: MaterialJob<Job>): Promise<void>;
  // A new job (MaterialJob.queue), written when the command commits.
  add(job: MaterialJob<Job>): void;
  // An id for a new job (job-<number>).
  nextId(): string;
}
