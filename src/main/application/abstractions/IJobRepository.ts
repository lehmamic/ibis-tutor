import type { MaterialJob } from '../../domain/material/MaterialJob.ts';
import type { Job } from '../../domain/material/types.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

// Why: jobs commit after the topics and the content, so an approved job never points to a topic that is not saved
// and never exists without its words and tasks.
export interface IJobRepository extends IUnitOfWorkParticipant {
  read(kidId: string, jobId: string): Promise<Job | null>;
  readAll(kidId: string): Promise<Job[]>;
  load(kidId: string, jobId: string): Promise<MaterialJob<Job> | null>;
  loadAll(kidId: string): Promise<MaterialJob<Job>[]>;
  save(job: MaterialJob<Job>): Promise<void>;
  add(job: MaterialJob<Job>): void;
  nextId(): string;
}
