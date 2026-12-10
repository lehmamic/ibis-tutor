// IJobContent.ts – What an approved job brings into practising: its words and tasks. Written under the content lock
// by the job repository when the command commits.
import type { Job } from '../../domain/material/types.ts';

export interface IJobContent {
  kidExists(kidId: string): Promise<boolean>;
  // Adds only what is not there yet: a half saved approval adds the rest, a second one nothing.
  addToPractice(kidId: string, job: Readonly<Job>): Promise<void>;
  // Is all of the job's content in practising already (a half saved approval brought it)? Then addToPractice adds
  // nothing, and the subject does not count the material again.
  inPractice(kidId: string, job: Readonly<Job>): Promise<boolean>;
}
