// IJobContent.ts – What an approved job changes outside itself: the subject it needs, and the words and tasks it
// brings into practising (with the subject's count of material and stumbling blocks). Written under the content
// lock: the subject at once, the words and tasks by the job repository when the command commits.
import type { Job } from "../../../shared/views/material.ts";

export interface IJobContent {
  kidExists(kidId: string): Promise<boolean>;
  // The subject with this name, or a new one (made for material).
  findOrMakeSubject(kidId: string, input: { name: string; color?: string }): Promise<{ id: string; name: string }>;
  // Adds only what is not there yet: a half saved approval adds the rest, a second one nothing.
  addToPractice(kidId: string, job: Readonly<Job>): Promise<void>;
}
